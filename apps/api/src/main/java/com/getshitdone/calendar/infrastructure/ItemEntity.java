package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.ItemType;
import com.getshitdone.calendar.domain.SourceTime;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.UUID;
import org.hibernate.annotations.JdbcType;
import org.hibernate.type.descriptor.jdbc.LocalDateTimeJdbcType;

@Entity
@Table(name = "calendar_items")
class ItemEntity {

  @Id private UUID id;
  private UUID ownerId;
  private String type;
  private String title;

  // Sent as it is. By default Hibernate goes through java.sql.Timestamp, which moves a time that
  // the server's own zone skips.
  @JdbcType(LocalDateTimeJdbcType.class)
  private LocalDateTime startLocal;

  private String timezone;
  private int startOffsetSeconds;
  private int durationMinutes;
  private UUID categoryId;
  private boolean countsTowardWorkload;
  private boolean blocksAvailability;
  private String description;
  private String location;
  private long version;
  private Instant createdAt;

  /** For JPA. */
  protected ItemEntity() {}

  ItemEntity(UUID ownerId, CalendarItem item, Instant createdAt) {
    this.id = item.id();
    this.ownerId = ownerId;
    this.createdAt = createdAt;
    set(item);
  }

  /** Takes everything that a change can alter. */
  void set(CalendarItem item) {
    this.type = item.type().name();
    this.title = item.title();
    this.startLocal = item.start().local();
    this.timezone = item.start().zone().getId();
    this.startOffsetSeconds = item.start().offset().getTotalSeconds();
    this.durationMinutes = Math.toIntExact(item.duration().toMinutes());
    this.categoryId = item.categoryId();
    this.countsTowardWorkload = item.countsTowardWorkload();
    this.blocksAvailability = item.blocksAvailability();
    this.description = item.description();
    this.location = item.location();
    this.version = item.version();
  }

  boolean belongsTo(UUID owner) {
    return ownerId.equals(owner);
  }

  CalendarItem toItem() {
    var start =
        new SourceTime(
            startLocal, ZoneId.of(timezone), ZoneOffset.ofTotalSeconds(startOffsetSeconds));
    return new CalendarItem(
        id,
        title,
        ItemType.valueOf(type),
        start,
        Duration.ofMinutes(durationMinutes),
        categoryId,
        countsTowardWorkload,
        blocksAvailability,
        description,
        location,
        version);
  }
}
