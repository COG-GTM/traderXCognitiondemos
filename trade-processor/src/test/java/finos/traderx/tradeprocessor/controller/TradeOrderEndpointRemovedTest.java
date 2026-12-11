package finos.traderx.tradeprocessor.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import finos.traderx.tradeprocessor.model.TradeOrder;
import finos.traderx.tradeprocessor.service.TradeService;

@WebMvcTest
class TradeOrderEndpointRemovedTest {

    @Autowired
    MockMvc mockMvc;

    @MockBean
    TradeService tradeService;

    @Test
    void anonymousOrderPostIsNotBooked() throws Exception {
        mockMvc.perform(post("/tradeservice/order")
                .header("Origin", "http://evil.example")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"id\":\"x\",\"accountId\":22214,\"security\":\"IBM\",\"side\":\"Sell\",\"quantity\":1000000}"))
                .andExpect(status().isNotFound());

        verify(tradeService, never()).processTrade(any(TradeOrder.class));
    }
}
