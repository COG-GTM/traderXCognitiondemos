package finos.traderx.tradeprocessor;

import org.springframework.beans.factory.annotation.Autowired;

import finos.traderx.messaging.Envelope;
import finos.traderx.messaging.socketio.SocketIOJSONSubscriber;
import finos.traderx.tradeprocessor.model.TradeOrder;
import finos.traderx.tradeprocessor.service.TradeService;

public class TradeFeedHandler extends SocketIOJSONSubscriber<TradeOrder> {
    static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(TradeFeedHandler.class);

    // trade-feed stamps "from" with the authenticated publisher; only trade-service may submit orders.
    static final String TRADE_SERVICE = "trade-service";

    public TradeFeedHandler(){
        super(TradeOrder.class);
    }
    @Autowired
    private TradeService tradeService;

    @Override
    public void onMessage(Envelope<?> envelope, TradeOrder order) {
        if (!TRADE_SERVICE.equals(envelope.getFrom())) {
            log.warn("Ignoring trade order {} from unauthorized publisher {}", order, envelope.getFrom());
            return;
        }
        try{
            tradeService.processTrade(order);
        } catch (Exception x){
            log.error("Error processing trade order {} in envelope {}",order,envelope);
            log.error("Error handling incoming trade order:",x);
        }
       
    }
    
}
