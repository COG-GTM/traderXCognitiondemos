import { Injectable } from '@angular/core';
import { environment } from 'main/environments/environment';
import { io, Socket } from "socket.io-client";

export interface FeedMessage<T = unknown> {
    type: string;
    from: string;
    topic: string;
    date: number;
    payload: T;
}

@Injectable({
    providedIn: 'root'
})
export class TradeFeedService {
    private socket: Socket;

    constructor() {
        this.connect();
    }

    private connect() {
        // create socketio client with long polling only
        this.socket = io(environment.tradeFeedUrl);
        
        this.socket.on("connect", this.onConnect);
        this.socket.on("disconnect", this.onDisconnect);
    }

    private onConnect = () => {
        console.log('Trade feed is connected, connection id' + this.socket.id);
    }

    private onDisconnect = () => {
        console.log('Trade feed is disconnected, connection id was ' + this.socket.id);
    }

    public subscribe<T>(topic: string, callback: (payload: T) => void) {
       
        const callbackFn = (args: FeedMessage<T>) => {
            console.log("received message -> "+ JSON.stringify(args));
            if (args.from !== 'System' && args.topic === topic) {
                callback(args.payload);
            }
        }
        this.socket.on('publish', callbackFn);
        this.socket.emit('subscribe', topic);
        console.log('subscribing', topic);
        return () => {
            this.unSubscribe(topic, callbackFn);
        }
    }

    public unSubscribe<T>(topic: string, callback: (message: FeedMessage<T>) => void) {
        console.log('unsubscribing' + topic)
        this.socket.emit('unsubscribe', topic);
        this.socket.off('publish', callback)
    }
}
