package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.CategoryService;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CategoryController {

  private final CategoryService service;

  CategoryController(CategoryService service) {
    this.service = service;
  }

  @GetMapping(path = "/api/v1/categories", produces = MediaType.APPLICATION_JSON_VALUE)
  List<CategoryResponse> list(@CurrentOwner OwnerId owner) {
    return service.list(owner).stream().map(CategoryResponse::of).toList();
  }

  // "produces" makes an unsupported Accept header fail before anything is saved, not after.
  @PostMapping(
      path = "/api/v1/categories",
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  @ResponseStatus(HttpStatus.CREATED)
  CategoryResponse create(@CurrentOwner OwnerId owner, @RequestBody CategoryRequest body) {
    return CategoryResponse.of(
        service.create(owner, body.name(), body.color(), body.countsTowardWorkload()));
  }

  @PatchMapping(
      path = "/api/v1/categories/{id}",
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  CategoryResponse change(
      @CurrentOwner OwnerId owner, @PathVariable UUID id, @RequestBody CategoryRequest body) {
    return CategoryResponse.of(
        service.change(owner, id, body.name(), body.color(), body.countsTowardWorkload()));
  }

  @DeleteMapping(path = "/api/v1/categories/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
  DeletedResponse delete(@CurrentOwner OwnerId owner, @PathVariable UUID id) {
    return new DeletedResponse(UndoResponse.of(service.delete(owner, id)));
  }
}
