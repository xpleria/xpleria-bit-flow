import {
  HubConnectionBuilder,
  HubConnectionState,
  type HubConnection,
  type IHttpConnectionOptions,
} from '@microsoft/signalr';
import { BehaviorSubject } from 'rxjs';

export interface HubOptions {
  connection?: HubConnection;
  autoReconnect?: boolean;
  httpOptions?: IHttpConnectionOptions;
  accessTokenFactory?: () => string | Promise<string>;
}
export class HubService {
  readonly connection: HubConnection;
  private readonly stateSubject: BehaviorSubject<HubConnectionState>;
  readonly state$;
  constructor(url: string, options: HubOptions = {}) {
    if (options.connection) this.connection = options.connection;
    else {
      const httpOptions = {
        ...options.httpOptions,
        ...(options.accessTokenFactory ? { accessTokenFactory: options.accessTokenFactory } : {}),
      };
      let builder = new HubConnectionBuilder().withUrl(url, httpOptions);
      if (options.autoReconnect ?? true) builder = builder.withAutomaticReconnect();
      this.connection = builder.build();
    }
    this.stateSubject = new BehaviorSubject(this.connection.state);
    this.state$ = this.stateSubject.asObservable();
    this.connection.onreconnecting(() => this.stateSubject.next(this.connection.state));
    this.connection.onreconnected(() => this.stateSubject.next(this.connection.state));
    this.connection.onclose(() => this.stateSubject.next(this.connection.state));
  }
  get isConnected(): boolean {
    return this.connection.state === HubConnectionState.Connected;
  }
  async start(): Promise<void> {
    const promise = this.connection.start();
    this.stateSubject.next(this.connection.state);
    try {
      await promise;
    } finally {
      this.stateSubject.next(this.connection.state);
    }
  }
  async stop(): Promise<void> {
    const promise = this.connection.stop();
    this.stateSubject.next(this.connection.state);
    try {
      await promise;
    } finally {
      this.stateSubject.next(this.connection.state);
    }
  }
  async invoke<T>(method: string, ...args: unknown[]): Promise<T> {
    if (!this.isConnected) throw new Error('Cannot invoke hub method while disconnected');
    return this.connection.invoke<T>(method, ...args);
  }
}
