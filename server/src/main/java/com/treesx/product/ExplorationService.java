package com.treesx.product;

import jakarta.validation.Validator;
import java.util.HashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service @Transactional(readOnly=true)
public class ExplorationService {
    private final ProductRepository products;
    private final PresentationRepository presentations;
    private final CategoryRepository categories;
    private final ExplorationCounterStore counters;
    private final ObjectMapper mapper;
    private final Validator validator;
    public ExplorationService(ProductRepository products,PresentationRepository presentations,CategoryRepository categories,
                              ExplorationCounterStore counters,ObjectMapper mapper,Validator validator) {
        this.products=products; this.presentations=presentations; this.categories=categories;
        this.counters=counters; this.mapper=mapper; this.validator=validator;
    }
    @Transactional public void record(ExplorationDtos.Event event) {
        if (event==null || !validator.validate(event).isEmpty()) throw error(HttpStatus.BAD_REQUEST,"探索记录格式无效");
        products.findById(event.productSlug()).filter(p -> p.listed)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND,"未找到已上架展品"));
        var config=presentations.findById(event.productSlug())
            .orElseThrow(() -> error(HttpStatus.SERVICE_UNAVAILABLE,"商品展示配置不可用"));
        Presentation presentation;
        try {
            presentation=mapper.readValue(config.configJson,Presentation.class);
            PresentationValidator.validate(presentation,validator);
            if (config.schemaVersion!=presentation.version()) throw new IllegalArgumentException();
        } catch(RuntimeException e) { throw error(HttpStatus.SERVICE_UNAVAILABLE,"商品展示配置不可用"); }
        boolean exists=switch(event.type()) {
            case "view" -> presentation.views().stream().anyMatch(v -> v.id().equals(event.referenceId()));
            case "part" -> presentation.hotspots().stream().anyMatch(h -> h.id().equals(event.referenceId()));
            case "structure" -> presentation.actions().stream().anyMatch(a -> a.id().equals(event.referenceId()));
            default -> false;
        };
        if (!exists) throw error(HttpStatus.BAD_REQUEST,"探索引用不属于该展品的有效配置");
        counters.increment(event);
    }
    public ExplorationDtos.Overview overview() {
        // Counts are interactions since collection began, never unique people or visits.
        long published=products.findAllByOrderBySortOrderAsc().stream().filter(p -> p.listed).count();
        var parts=counters.popularParts();
        Map<String,Map<String,String>> labels=new HashMap<>();
        for(var config:presentations.findAllById(parts.stream().map(ExplorationDtos.Part::productSlug).distinct().toList())) {
            try {
                var presentation=mapper.readValue(config.configJson,Presentation.class);
                Map<String,String> names=new HashMap<>();
                for(var hotspot:presentation.hotspots()) names.put(hotspot.id(),hotspot.name());
                labels.put(config.slug,names);
            } catch(RuntimeException ignored) { /* Preserve historic IDs if a configuration is unavailable. */ }
        }
        var namedParts=parts.stream().map(p -> new ExplorationDtos.Part(p.productSlug(),p.productName(),p.referenceId(),
            labels.getOrDefault(p.productSlug(),Map.of()).getOrDefault(p.referenceId(),p.referenceId()),p.count())).toList();
        return new ExplorationDtos.Overview(published,categories.count(),counters.totals(),counters.popularExhibits(),namedParts);
    }
    private static ResponseStatusException error(HttpStatus status,String detail) { return new ResponseStatusException(status,detail); }
}
