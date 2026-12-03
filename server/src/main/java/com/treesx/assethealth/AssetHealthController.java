package com.treesx.assethealth;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AssetHealthController {
    private final AssetHealthService service;
    public AssetHealthController(AssetHealthService service) { this.service = service; }
    @GetMapping("/api/v1/admin/products/{slug}/health")
    public AssetHealthDtos.Health health(@PathVariable String slug) { return service.health(slug); }
    @GetMapping("/api/v1/products/{slug}/facts")
    public AssetHealthDtos.Facts facts(@PathVariable String slug) { return service.facts(slug); }
}
