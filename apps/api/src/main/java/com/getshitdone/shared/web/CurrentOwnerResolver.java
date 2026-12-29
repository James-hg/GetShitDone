package com.getshitdone.shared.web;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.util.List;
import java.util.UUID;
import org.springframework.core.MethodParameter;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Supplies {@link CurrentOwner} parameters from the authentication's name alone, which holds the
 * account id. So no other module needs to know how logging in works.
 */
@Component
class CurrentOwnerResolver implements HandlerMethodArgumentResolver, WebMvcConfigurer {

  @Override
  public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
    resolvers.add(this);
  }

  @Override
  public boolean supportsParameter(MethodParameter parameter) {
    return parameter.hasParameterAnnotation(CurrentOwner.class)
        && parameter.getParameterType() == OwnerId.class;
  }

  @Override
  public OwnerId resolveArgument(
      MethodParameter parameter,
      ModelAndViewContainer container,
      NativeWebRequest request,
      WebDataBinderFactory binderFactory) {
    var principal = request.getUserPrincipal();
    // Only reachable if such an endpoint were made public by mistake. It stays closed.
    if (principal == null) {
      throw new Failure(Failure.Kind.UNAUTHENTICATED, "UNAUTHENTICATED");
    }
    return new OwnerId(UUID.fromString(principal.getName()));
  }
}
