package finos.traderx.tradeprocessor;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import finos.traderx.messaging.socketio.SocketIOEnvelope;
import finos.traderx.tradeprocessor.model.TradeOrder;
import finos.traderx.tradeprocessor.model.TradeSide;
import finos.traderx.tradeprocessor.service.TradeService;

class TradeFeedHandlerTest {

    private final TradeService tradeService = mock(TradeService.class);
    private final TradeFeedHandler handler = new TradeFeedHandler();
    private final TradeOrder order = new TradeOrder("o1", 22214, "IBM", TradeSide.Sell, 1000000);

    TradeFeedHandlerTest() {
        ReflectionTestUtils.setField(handler, "tradeService", tradeService);
    }

    private SocketIOEnvelope<TradeOrder> envelopeFrom(String from) {
        SocketIOEnvelope<TradeOrder> envelope = new SocketIOEnvelope<>("/trades", order);
        envelope.setFrom(from);
        return envelope;
    }

    @Test
    void ordersNotPublishedByTradeServiceAreIgnored() {
        handler.onMessage(envelopeFrom("pTq3xYz-anonymous-socket-id"), order);
        handler.onMessage(envelopeFrom(null), order);
        verify(tradeService, never()).processTrade(any());
    }

    @Test
    void ordersPublishedByTradeServiceAreBooked() {
        handler.onMessage(envelopeFrom("trade-service"), order);
        verify(tradeService).processTrade(order);
    }
}
