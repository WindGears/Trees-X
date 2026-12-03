package com.treesx.product;

import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** One bounded bucket per server process; stores no caller identity. */
@Component
public class ExplorationRateLimit {
    private final double rate;
    private final int capacity;
    private final LongSupplier clock;
    private double tokens;
    private long previous;
    @Autowired
    public ExplorationRateLimit(@Value("${trees.explorations.rate-per-second:20}") double rate,
                                @Value("${trees.explorations.burst:40}") int capacity) {
        this(rate,capacity,System::nanoTime);
    }
    ExplorationRateLimit(double rate,int capacity,LongSupplier clock) {
        if (!Double.isFinite(rate) || rate<=0 || rate>10000 || capacity<1 || capacity>10000)
            throw new IllegalArgumentException("探索记录限流配置无效");
        this.rate=rate; this.capacity=capacity; this.clock=clock; tokens=capacity; previous=clock.getAsLong();
    }
    public synchronized boolean acquire() {
        long now=clock.getAsLong();
        tokens=Math.min(capacity,tokens+Math.max(0,now-previous)/1_000_000_000.0*rate); previous=now;
        if (tokens<1) return false;
        tokens-=1; return true;
    }
}
