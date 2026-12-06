package com.treesx.product;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ExplorationCounterStore {
    private final JdbcTemplate jdbc;
    public ExplorationCounterStore(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    public void increment(ExplorationDtos.Event event) {
        // The unique key and database-side addition also handle simultaneous first writes.
        jdbc.update("""
            INSERT INTO exploration_counts (product_slug,event_type,reference_id,event_count) VALUES (?,?,?,1)
            ON DUPLICATE KEY UPDATE event_count=IF(event_count<9223372036854775807,event_count+1,event_count)
            """,event.productSlug(),event.type(),event.referenceId());
    }
    public ExplorationDtos.Totals totals() {
        return jdbc.queryForObject("""
            SELECT COALESCE(SUM(CASE WHEN event_type='view' THEN event_count ELSE 0 END),0) AS views,
                   COALESCE(SUM(CASE WHEN event_type='part' THEN event_count ELSE 0 END),0) AS parts,
                   COALESCE(SUM(CASE WHEN event_type='structure' THEN event_count ELSE 0 END),0) AS structures
            FROM exploration_counts
            """,(rs,row) -> new ExplorationDtos.Totals(rs.getLong("views"),rs.getLong("parts"),rs.getLong("structures")));
    }
    public List<ExplorationDtos.Exhibit> popularExhibits() {
        return jdbc.query("""
            SELECT c.product_slug,p.name,
                   SUM(CASE WHEN c.event_type='view' THEN c.event_count ELSE 0 END) AS views,
                   SUM(CASE WHEN c.event_type='part' THEN c.event_count ELSE 0 END) AS parts,
                   SUM(CASE WHEN c.event_type='structure' THEN c.event_count ELSE 0 END) AS structures
            FROM exploration_counts c JOIN products p ON p.slug=c.product_slug
            GROUP BY c.product_slug,p.name
            ORDER BY views DESC,parts+structures DESC,c.product_slug ASC LIMIT 10
            """,(rs,row) -> new ExplorationDtos.Exhibit(rs.getString("product_slug"),rs.getString("name"),
                rs.getLong("views"),rs.getLong("parts"),rs.getLong("structures")));
    }
    public List<ExplorationDtos.Part> popularParts() {
        return jdbc.query("""
            SELECT c.product_slug,p.name,c.reference_id,c.event_count
            FROM exploration_counts c JOIN products p ON p.slug=c.product_slug
            WHERE c.event_type='part'
            ORDER BY c.event_count DESC,c.product_slug ASC,c.reference_id ASC LIMIT 10
            """,(rs,row) -> new ExplorationDtos.Part(rs.getString("product_slug"),rs.getString("name"),
                rs.getString("reference_id"),rs.getString("reference_id"),"",rs.getLong("event_count")));
    }
    public void resetAll() {
        jdbc.update("DELETE FROM exploration_counts");
    }
}
