package com.treesx.product;

import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ExplorationRateLimitTest {
    @Test void tokenBucketCapsBurstsRefillsAndKeepsNoCallerState() {
        var time=new AtomicLong();
        var limit=new ExplorationRateLimit(2,2,time::get);
        assertTrue(limit.acquire()); assertTrue(limit.acquire()); assertFalse(limit.acquire());
        time.addAndGet(250_000_000); assertFalse(limit.acquire());
        time.addAndGet(250_000_000); assertTrue(limit.acquire()); assertFalse(limit.acquire());
        time.addAndGet(60_000_000_000L);
        assertTrue(limit.acquire()); assertTrue(limit.acquire()); assertFalse(limit.acquire());
    }
    @Test void invalidLimitsFailBeforeAcceptingTraffic() {
        for(double rate:new double[]{0,-1,Double.NaN,Double.POSITIVE_INFINITY,10001})
            assertThrows(IllegalArgumentException.class,() -> new ExplorationRateLimit(rate,40));
        for(int burst:new int[]{0,-1,10001})
            assertThrows(IllegalArgumentException.class,() -> new ExplorationRateLimit(20,burst));
    }
}
