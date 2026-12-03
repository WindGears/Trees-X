-- Anonymous interaction totals only. No visitor, network, session or device identifiers.
CREATE TABLE exploration_counts (
    product_slug VARCHAR(80) NOT NULL,
    event_type VARCHAR(12) NOT NULL,
    reference_id VARCHAR(160) COLLATE utf8mb4_bin NOT NULL,
    event_count BIGINT NOT NULL DEFAULT 1,
    PRIMARY KEY (product_slug, event_type, reference_id),
    CONSTRAINT fk_exploration_product FOREIGN KEY (product_slug) REFERENCES products(slug) ON DELETE CASCADE,
    CONSTRAINT ck_exploration_type CHECK (event_type IN ('view', 'part', 'structure')),
    CONSTRAINT ck_exploration_count CHECK (event_count > 0)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
