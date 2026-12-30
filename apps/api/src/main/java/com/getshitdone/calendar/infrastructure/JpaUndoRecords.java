package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.application.UndoRecords;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.Session;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Plain SQL, because rows are copied with {@code to_jsonb} and read back with {@code
 * jsonb_populate_record}. "cast(x as y)" is used because JPA reads a colon as a parameter. An empty
 * string stands for a null id, whose type the driver could not tell.
 */
@Component
class JpaUndoRecords implements UndoRecords {

  private static final String OF_OWNER = " where owner_id = :owner and id = :token";

  private final EntityManager entities;
  private final JsonMapper json;

  JpaUndoRecords(EntityManager entities, JsonMapper json) {
    this.entities = entities;
    this.json = json;
  }

  @Override
  public void keep(
      OwnerId owner, UUID token, UUID itemId, UUID categoryId, Map<UUID, Long> after, Instant now) {
    var versions = new LinkedHashMap<String, Long>();
    after.forEach((id, version) -> versions.put(id.toString(), version));
    entities
        .createNativeQuery(
            "insert into undo_records"
                + " (id, owner_id, item_id, before, after, undone, created_at)"
                + " values (:token, :owner, cast(nullif(:item, '') as uuid),"
                + " jsonb_build_object("
                + "'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]')"
                + " from calendar_items i where i.owner_id = :owner"
                + " and jsonb_exists(cast(:after as jsonb), cast(i.id as text))),"
                + " 'category', (select to_jsonb(c) from categories c where c.owner_id = :owner"
                + " and c.id = cast(nullif(:category, '') as uuid))),"
                + " cast(:after as jsonb), false, :now)")
        .setParameter("token", token)
        .setParameter("owner", owner.value())
        .setParameter("item", text(itemId))
        .setParameter("category", text(categoryId))
        .setParameter("after", json.writeValueAsString(versions))
        .setParameter("now", now)
        .executeUpdate();
  }

  @Override
  @SuppressWarnings("unchecked")
  public Optional<Claimed> claim(OwnerId owner, UUID token) {
    List<Object[]> found =
        of(
                owner,
                token,
                "select undone, before -> 'category' ->> 'id' from undo_records"
                    + OF_OWNER
                    + " for update")
            .getResultList();
    if (found.isEmpty()) {
      return Optional.empty();
    }
    List<Object[]> rows =
        of(
                owner,
                token,
                "select cast(e ->> 'id' as uuid), cast(e ->> 'category_id' as uuid),"
                    + " cast(u.after ->> (e ->> 'id') as bigint), cast(e ->> 'version' as bigint)"
                    + " from undo_records u cross join jsonb_array_elements(u.before -> 'items') e"
                    + OF_OWNER
                    + " order by 1")
            .getResultList();
    var items =
        rows.stream()
            .map(row -> {
              var mustBe = row[2] == null ? null : ((Number) row[2]).longValue();
              // One above the version after the change, or above the one that was deleted.
              var last = mustBe == null ? ((Number) row[3]).longValue() : mustBe;
              return new Item((UUID) row[0], (UUID) row[1], mustBe, last + 1);
            })
            .toList();
    var record = found.getFirst();
    var category = record[1] == null ? null : UUID.fromString((String) record[1]);
    return Optional.of(new Claimed((Boolean) record[0], category, items));
  }

  @Override
  public boolean restoreCategory(OwnerId owner, UUID token) {
    // The name is the only thing that can be in the way.
    return of(
                owner,
                token,
                "insert into categories select (jsonb_populate_record(cast(null as categories),"
                    + " before -> 'category')).* from undo_records"
                    + OF_OWNER
                    + " on conflict do nothing")
            .executeUpdate()
        == 1;
  }

  @Override
  public void restoreItem(OwnerId owner, UUID token, Item item, UUID categoryId, boolean exists) {
    // The row as it was, with the two things that may differ now.
    var row =
        "(select jsonb_populate_record(cast(null as calendar_items), e || jsonb_build_object("
            + "'version', cast(:version as bigint),"
            + " 'category_id', cast(nullif(:category, '') as uuid))) as r"
            + " from undo_records u cross join jsonb_array_elements(u.before -> 'items') e"
            + OF_OWNER
            + " and e ->> 'id' = cast(:item as text)) as kept";
    String sql;
    if (exists) {
      // Written over, not deleted and added again, so that what belongs to the item stays.
      var columns = itemColumns();
      sql =
          "update calendar_items set ("
              + columns
              + ") = (select "
              + columns
              + " from (select (r).* from "
              + row
              + ") as expanded) where owner_id = :owner and id = :item";
    } else {
      sql = "insert into calendar_items select (r).* from " + row;
    }
    of(owner, token, sql)
        .setParameter("item", item.id())
        .setParameter("version", item.restoredVersion())
        .setParameter("category", text(categoryId))
        .executeUpdate();
  }

  @Override
  public void markUndone(OwnerId owner, UUID token) {
    of(owner, token, "update undo_records set undone = true" + OF_OWNER).executeUpdate();
  }

  @Override
  public Optional<Found> findChange(OwnerId owner, UUID itemId, long version) {
    return latest(
        owner, itemId, version, "cast(after ->> cast(:item as text) as bigint) = :version");
  }

  @Override
  public Optional<Found> findDeletion(OwnerId owner, UUID itemId, long version) {
    return latest(
        owner,
        itemId,
        version,
        "jsonb_typeof(after -> cast(:item as text)) = 'null'"
            + " and cast(before -> 'items' -> 0 ->> 'version' as bigint) = :version");
  }

  @Override
  public void forget(OwnerId owner, Instant cutoff) {
    entities
        .createNativeQuery(
            "delete from undo_records where owner_id = :owner and created_at < :cutoff")
        .setParameter("owner", owner.value())
        .setParameter("cutoff", cutoff)
        .executeUpdate();
  }

  private Optional<Found> latest(OwnerId owner, UUID itemId, long version, String condition) {
    return entities
        .unwrap(Session.class)
        .createNativeQuery(
            "select id, created_at from undo_records where owner_id = :owner and item_id = :item"
                + " and not undone and "
                + condition
                + " order by created_at desc limit 1",
            Object[].class)
        .addScalar("id", UUID.class)
        .addScalar("created_at", Instant.class)
        .setParameter("owner", owner.value())
        .setParameter("item", itemId)
        .setParameter("version", version)
        .getResultList()
        .stream()
        .findFirst()
        .map(row -> new Found((UUID) row[0], (Instant) row[1]));
  }

  /** Read from the database, so that a column added later is put back too. */
  private String itemColumns() {
    return (String)
        entities
            .createNativeQuery(
                "select string_agg(quote_ident(attname), ', ' order by attnum) from pg_attribute"
                    + " where attrelid = cast('calendar_items' as regclass)"
                    + " and attnum > 0 and not attisdropped and attgenerated = ''")
            .getSingleResult();
  }

  private Query of(OwnerId owner, UUID token, String sql) {
    return entities
        .createNativeQuery(sql)
        .setParameter("owner", owner.value())
        .setParameter("token", token);
  }

  private static String text(UUID id) {
    return id == null ? "" : id.toString();
  }
}
