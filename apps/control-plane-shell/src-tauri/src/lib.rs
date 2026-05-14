use std::{
    fs::{self, OpenOptions},
    net::{SocketAddr, TcpStream},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::Duration,
};
use tauri::Manager;

const CONTROL_PLANE_ORIGIN: &str = "http://127.0.0.1:8787";
const CONTROL_PLANE_ADDR: &str = "127.0.0.1:8787";
const BACKEND_RESOURCE_DIR: &str = "fly-video-backend";
const BACKEND_ENTRYPOINT: &str = "dist/src/control-plane/runtime/control-plane-backend.js";

struct BackendSupervisor {
    child: Mutex<Option<Child>>,
}

impl BackendSupervisor {
    fn new(child: Option<Child>) -> Self {
        Self {
            child: Mutex::new(child),
        }
    }
}

impl Drop for BackendSupervisor {
    fn drop(&mut self) {
        if let Ok(mut child) = self.child.lock() {
            if let Some(mut process) = child.take() {
                let _ = process.kill();
                let _ = process.wait();
            }
        }
    }
}

#[tauri::command]
fn launcher_contract() -> serde_json::Value {
    serde_json::json!({
        "residentSupervisor": true,
        "browserFirst": true,
        "apiOrigin": CONTROL_PLANE_ORIGIN,
        "startupDefaultEnabled": true,
        "bundledBackend": true
    })
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--login-start".into()]),
        ))
        .invoke_handler(tauri::generate_handler![launcher_contract])
        .setup(|app| {
            let child = match start_backend(app.handle()) {
                Ok(child) => child,
                Err(error) => {
                    eprintln!("FLY Video backend startup failed: {error}");
                    None
                }
            };
            app.manage(BackendSupervisor::new(child));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running FLY Video Control Plane launcher");
}

fn start_backend<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<Option<Child>, String> {
    if backend_port_is_open() {
        return Ok(None);
    }

    let resource_dir = app
        .path()
        .resource_dir()
        .or_else(|_| resource_dir_from_current_exe())
        .map_err(|error| format!("resource directory unavailable: {error}"))?;
    let backend_dir = find_backend_dir(resource_dir)?;
    let backend_entrypoint = backend_dir.join(BACKEND_ENTRYPOINT);
    if !backend_entrypoint.is_file() {
        return Err(format!(
            "backend entrypoint not found at {}",
            backend_entrypoint.display()
        ));
    }

    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|error| format!("app config directory unavailable: {error}"))?;
    fs::create_dir_all(&config_dir).map_err(|error| {
        format!(
            "could not create config directory {}: {error}",
            config_dir.display()
        )
    })?;
    let config_path = config_dir.join("config.json");

    let log_dir = app
        .path()
        .app_log_dir()
        .unwrap_or_else(|_| config_dir.join("logs"));
    let _ = fs::create_dir_all(&log_dir);
    let stdout = log_file(log_dir.join("backend.stdout.log"));
    let stderr = log_file(log_dir.join("backend.stderr.log"));

    let mut command = Command::new(find_node_binary(&backend_dir));
    command
        .arg(&backend_entrypoint)
        .arg("--config")
        .arg(&config_path)
        .current_dir(&backend_dir)
        .stdin(Stdio::null())
        .stdout(stdout)
        .stderr(stderr)
        .env("FLY_VIDEO_CONTROL_PLANE_SHELL", "1");

    command
        .spawn()
        .map(Some)
        .map_err(|error| format!("could not start bundled backend: {error}"))
}

fn log_file(path: PathBuf) -> Stdio {
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .map(Stdio::from)
        .unwrap_or_else(|_| Stdio::null())
}

fn find_backend_dir(resource_dir: PathBuf) -> Result<PathBuf, String> {
    let bundled = resource_dir.join(BACKEND_RESOURCE_DIR);
    if bundled.join(BACKEND_ENTRYPOINT).is_file() {
        return Ok(bundled);
    }

    let repo_backend = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .join(BACKEND_RESOURCE_DIR);
    if repo_backend.join(BACKEND_ENTRYPOINT).is_file() {
        return Ok(repo_backend);
    }

    let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../..");
    if repo_root.join(BACKEND_ENTRYPOINT).is_file() {
        return Ok(repo_root);
    }

    Err(format!(
        "backend resources missing; expected {} inside the app bundle",
        bundled.display()
    ))
}

fn find_node_binary(backend_dir: &std::path::Path) -> PathBuf {
    let bundled_node = backend_dir.join("node/bin/node");
    if bundled_node.is_file() {
        return bundled_node;
    }
    PathBuf::from("node")
}

fn resource_dir_from_current_exe() -> Result<PathBuf, std::io::Error> {
    let exe = std::env::current_exe()?;
    Ok(exe
        .parent()
        .and_then(|macos_dir| macos_dir.parent())
        .map(|contents_dir| contents_dir.join("Resources"))
        .unwrap_or_else(|| PathBuf::from("Resources")))
}

fn backend_port_is_open() -> bool {
    let Ok(addr) = CONTROL_PLANE_ADDR.parse::<SocketAddr>() else {
        return false;
    };
    TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_ok()
}
