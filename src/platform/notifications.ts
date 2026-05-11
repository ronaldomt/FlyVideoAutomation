export interface Notifier {
  notify(title: string, message: string): Promise<void> | void;
}

export class NoopNotifier implements Notifier {
  notify(): void {}
}
