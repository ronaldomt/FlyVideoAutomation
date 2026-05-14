import { defaultLoginStartSettings, type LoginStartSettings } from '../../control-plane/runtime/runtime-state.js';

export interface LoginStartAdapter {
  platform: 'macos' | 'windows';
  read(): Promise<LoginStartSettings>;
  write(settings: LoginStartSettings): Promise<LoginStartSettings>;
}

export class MemoryLoginStartAdapter implements LoginStartAdapter {
  private settings: LoginStartSettings;
  readonly platform: 'macos' = 'macos';
  constructor(initial: LoginStartSettings = defaultLoginStartSettings()) {
    this.settings = initial;
  }
  async read(): Promise<LoginStartSettings> { return this.settings; }
  async write(settings: LoginStartSettings): Promise<LoginStartSettings> { this.settings = settings; return this.settings; }
}
