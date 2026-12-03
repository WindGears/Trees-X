package com.treesx.assethealth;

import java.util.List;

public final class AssetHealthDtos {
    private AssetHealthDtos() {}
    public record Check(String id, String status, String message, List<String> details) {}
    public record Facts(String slug, long revision, Integer independentParts, String independentPartsEvidence,
                        Integer hotspotCount, Integer guideStepCount, Integer viewCount, Integer actionCount,
                        List<String> capabilities, Long resourceBytes) {}
    public record Health(String slug, long revision, String scope, List<Check> checks, Facts facts) {}
}
