package finos.traderx.messaging.socketio;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Map;

import org.junit.jupiter.api.Test;

import finos.traderx.messaging.Envelope;

class SocketIOAuthTokenTest {

    @Test
    void publisherSendsServiceTokenInHandshake() {
        SocketIOJSONPublisher<Object> publisher = new SocketIOJSONPublisher<Object>() {};
        publisher.setAuthToken("service-token");
        assertEquals(Map.of("token", "service-token"), publisher.getIOOptions().auth);
    }

    @Test
    void subscriberSendsServiceTokenInHandshake() {
        SocketIOJSONSubscriber<Object> subscriber = new SocketIOJSONSubscriber<Object>(Object.class) {
            @Override
            public void onMessage(Envelope<?> envelope, Object message) {}
        };
        subscriber.setAuthToken("service-token");
        assertEquals(Map.of("token", "service-token"), subscriber.getIOOptions().auth);
    }

    @Test
    void noTokenConfiguredSendsNoAuth() {
        SocketIOJSONPublisher<Object> publisher = new SocketIOJSONPublisher<Object>() {};
        publisher.setAuthToken("");
        assertNull(publisher.getIOOptions().auth);
    }
}
