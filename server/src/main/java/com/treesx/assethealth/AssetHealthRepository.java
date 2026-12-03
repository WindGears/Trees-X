package com.treesx.assethealth;

import com.treesx.product.ProductEntity;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/** A projection keeps health checks read-only and independent from the editor's mutable entity state. */
public interface AssetHealthRepository extends Repository<ProductEntity, String> {
    interface SavedProduct {
        String getSlug();
        String getCover();
        long getRevision();
        boolean getListed();
        Integer getSchemaVersion();
        String getConfigJson();
    }
    @Query("""
        select p.slug as slug, p.cover as cover, p.revision as revision, p.listed as listed,
               c.schemaVersion as schemaVersion, c.configJson as configJson
        from ProductEntity p left join PresentationEntity c on c.slug = p.slug where p.slug = :slug
        """)
    Optional<SavedProduct> findSaved(@Param("slug") String slug);
}
