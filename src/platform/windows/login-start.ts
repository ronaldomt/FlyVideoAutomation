import { defaultLoginStartSettings, type LoginStartSettings } from '../../control-plane/runtime/runtime-state.js';

export class WindowsLoginStartAdapter {
  readonly platform = 'windows' as const;
  private settings: LoginStartSettings;
  constructor(initial: LoginStartSettings = defaultLoginStartSettings()) {
    this.settings = initial;
  }
  async read(): Promise<LoginStartSettings> { return this.settings; }
  async write(settings: LoginStartSettings): Promise<LoginStartSettings> { this.settings = settings; return this.settings; }
}
