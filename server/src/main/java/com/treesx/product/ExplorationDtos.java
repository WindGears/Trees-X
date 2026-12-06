package com.treesx.product;

import jakarta.validation.constraints.*;
import java.util.List;

public final class ExplorationDtos {
    private ExplorationDtos() {}
    public record Event(
        @NotBlank @Pattern(regexp="[a-z0-9]+(?:-[a-z0-9]+)*") @Size(max=80) String productSlug,
        @NotNull @Pattern(regexp="view|part|structure") String type,
        @NotBlank @Size(max=160) String referenceId
    ) {}
    public record Totals(long views,long parts,long structures) {}
    public record Exhibit(String productSlug,String name,long views,long parts,long structures) {}
    public record Part(String productSlug,String productName,String referenceId,String name,String group,long count) {}
    public record Overview(long publishedProducts,long categories,Totals totals,
                           List<Exhibit> popularExhibits,List<Part> popularParts) {}
}
