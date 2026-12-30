package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.ItemType;
import com.getshitdone.calendar.domain.SourceTime;
import com.getshitdone.calendar.domain.Timing;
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

  private boolean allDay;
  // Both null for an all-day item, which is in no zone.
  private String timezone;
  private Integer startOffsetSeconds;
  // Nothing for a reminder at a time. Whole days of 1440 for an all-day item.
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
    switch (item.timing()) {
      case Timing.Timed(var start, var length) -> setTimes(start, length);
      case Timing.Point(var at) -> setTimes(at, Duration.ZERO);
      case Timing.AllDay(var start, var end) -> {
        this.allDay = true;
        // Midnight and whole days, so that one query finds every shape.
        this.startLocal = start.atStartOfDay();
        this.timezone = null;
        this.startOffsetSeconds = null;
        this.durationMinutes =
            Math.toIntExact(Duration.between(startLocal, end.atStartOfDay()).toMinutes());
      }
    }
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
    return new CalendarItem(
        id,
        title,
        ItemType.valueOf(type),
        timing(),
        categoryId,
        countsTowardWorkload,
        blocksAvailability,
        description,
        location,
        version);
  }

  private void setTimes(SourceTime start, Duration length) {
    this.allDay = false;
    this.startLocal = start.local();
    this.timezone = start.zone().getId();
    this.startOffsetSeconds = start.offset().getTotalSeconds();
    this.durationMinutes = Math.toIntExact(length.toMinutes());
  }

  private Timing timing() {
    var length = Duration.ofMinutes(durationMinutes);
    if (allDay) {
      return new Timing.AllDay(startLocal.toLocalDate(), startLocal.plus(length).toLocalDate());
    }
    var start =
        new SourceTime(
            startLocal, ZoneId.of(timezone), ZoneOffset.ofTotalSeconds(startOffsetSeconds));
    return length.isZero() ? new Timing.Point(start) : new Timing.Timed(start, length);
  }
}
