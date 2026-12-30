package com.getshitdone;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.AccessTarget.CodeUnitAccessTarget;
import com.tngtech.archunit.core.domain.Dependency;
import com.tngtech.archunit.core.domain.JavaAccess;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.domain.JavaModifier;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.util.Map;
import java.util.Set;
import java.util.function.BiPredicate;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The rules of docs/ARCHITECTURE.md, section 7. ArchitectureTest shows that each one can fail.
 *
 * <p>Our packages are written as {@code ..getshitdone..}. A bare {@code ..domain..} would also
 * match library packages such as {@code org.springframework.data.domain}.
 */
final class ArchitectureRules {

  private static final String DOMAIN = "..getshitdone.*.domain..";
  private static final String RECURRENCE = "..getshitdone.*.domain.recurrence..";
  private static final String APPLICATION = "..getshitdone.*.application..";
  private static final String WEB = "..getshitdone..web..";
  private static final String INFRASTRUCTURE = "..getshitdone..infrastructure..";

  /** JPA itself, and the libraries through which it is used. */
  private static final String[] PERSISTENCE = {
    "jakarta.persistence..",
    "org.hibernate..",
    "org.springframework.data..",
    "org.springframework.orm.."
  };

  /** The only classes outside java.lang, java.time and java.util that domain may use. */
  private static final Set<String> DOMAIN_JDK_CLASSES =
      Set.of(
          "java.security.SecureRandom",
          "java.security.MessageDigest",
          "java.security.NoSuchAlgorithmException",
          "java.text.Normalizer",
          "java.text.Normalizer$Form",
          "java.nio.charset.Charset",
          "java.nio.charset.StandardCharsets");

  /**
   * All an application class may use from Spring. Propagation and Isolation are the types of
   * {@code @Transactional}'s own attributes, and ArchUnit sees their defaults on every use.
   */
  private static final Set<String> APPLICATION_SPRING_CLASSES =
      Set.of(
          "org.springframework.stereotype.Service",
          "org.springframework.transaction.annotation.Transactional",
          "org.springframework.transaction.annotation.Propagation",
          "org.springframework.transaction.annotation.Isolation");

  /** The arrows in section 1. Anything not listed is forbidden. */
  private static final Map<String, Set<String>> ARROWS =
      Map.of(
          "onboarding", Set.of("identity", "preferences", "calendar"),
          "feed", Set.of("calendar"));

  /** Every module may use it, and it uses none of them. */
  private static final String SHARED = "shared";

  private static final DescribedPredicate<JavaClass> SPRING_OR_JPA =
      JavaClass.Predicates.resideInAnyPackage(persistenceAnd("org.springframework.."));

  /** Rule 1. */
  static final ArchRule DOMAIN_IS_PLAIN_JAVA =
      classes()
          .that()
          .resideInAPackage(DOMAIN)
          .should()
          .onlyDependOnClassesThat(
              JavaClass.Predicates.resideInAnyPackage(
                      "java.lang..", "java.time..", "java.util..", DOMAIN, "..getshitdone.shared")
                  .or(named(DOMAIN_JDK_CLASSES)));

  /** Rule 2. */
  static final ArchRule WEB_AVOIDS_PERSISTENCE =
      noClasses()
          .that()
          .resideInAPackage(WEB)
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage(persistenceAnd(INFRASTRUCTURE));

  /** Rule 3. */
  static final ArchRule APPLICATION_AVOIDS_WEB_AND_PERSISTENCE =
      noClasses()
          .that()
          .resideInAPackage(APPLICATION)
          .should()
          .dependOnClassesThat()
          .resideInAnyPackage(persistenceAnd(WEB, INFRASTRUCTURE));

  /** Rule 4. */
  static final ArchRule MODULES_EXPOSE_ONLY_THEIR_ROOT_PACKAGE =
      classes()
          .should(
              useOtherModulesOnlyIf(
                  "use only the root package of another module",
                  (from, to) -> to.module().equals(SHARED) || to.isRootPackage()));

  /** Rule 5, the arrows. */
  static final ArchRule MODULES_FOLLOW_THE_ARROWS =
      classes()
          .should(
              useOtherModulesOnlyIf(
                  "use other modules only along the arrows in section 1",
                  (from, to) ->
                      to.module().equals(SHARED)
                          || ARROWS.getOrDefault(from.module(), Set.of()).contains(to.module())));

  /** Rule 5, the cycles. Still holds if a wrong arrow is ever added to the list above. */
  static final ArchRule MODULES_HAVE_NO_CYCLES =
      slices().matching("..getshitdone.(*)..").should().beFreeOfCycles();

  /**
   * Rule 7. Every method a repository offers, inherited ones included, starts with the owner, so
   * that Spring Data's {@code findById} cannot slip in. Private helpers are not offered.
   */
  static final ArchRule REPOSITORIES_ASK_FOR_THE_OWNER_FIRST =
      classes()
          .that()
          .resideInAnyPackage("..getshitdone.calendar..", "..getshitdone.preferences..")
          .and()
          .haveSimpleNameEndingWith("Repository")
          .should(
              new ArchCondition<JavaClass>("take OwnerId as the first parameter of every method") {
                @Override
                public void check(JavaClass repository, ConditionEvents events) {
                  for (JavaMethod method : repository.getAllMethods()) {
                    if (method.getOwner().isEquivalentTo(Object.class)
                        || method.getModifiers().contains(JavaModifier.PRIVATE)
                        || method.getModifiers().contains(JavaModifier.SYNTHETIC)
                        || startsWithOwner(method)) {
                      continue;
                    }
                    events.add(
                        SimpleConditionEvent.violated(
                            repository,
                            repository.getName()
                                + " offers "
                                + method.getFullName()
                                + " without the owner first"));
                  }
                }
              });

  /** Rule 8. */
  static final ArchRule APPLICATION_USES_LITTLE_OF_SPRING_AND_NO_HTTP =
      noClasses()
          .that()
          .resideInAPackage(APPLICATION)
          .should()
          .dependOnClassesThat(
              JavaClass.Predicates.resideInAnyPackage(
                      "org.springframework..",
                      "jakarta.servlet..",
                      "java.net.http..",
                      "com.sun.net.httpserver..")
                  .and(DescribedPredicate.not(named(APPLICATION_SPRING_CLASSES))));

  /** Rule 9. {@code shared} has a root package too. */
  static final ArchRule ROOT_PACKAGES_ARE_PLAIN_INTERFACES =
      classes()
          .should(
              new ArchCondition<JavaClass>(
                  "in a module's root package, use no sub-package of the module, no Spring"
                      + " and no JPA") {
                @Override
                public void check(JavaClass origin, ConditionEvents events) {
                  var from = Place.of(origin);
                  if (from == null || !from.isRootPackage()) {
                    return;
                  }
                  for (Dependency dependency : origin.getDirectDependenciesFromSelf()) {
                    var target = dependency.getTargetClass().getBaseComponentType();
                    var to = Place.of(target);
                    var ownSubPackage =
                        to != null && to.module().equals(from.module()) && !to.isRootPackage();
                    if (ownSubPackage || SPRING_OR_JPA.test(target)) {
                      events.add(
                          SimpleConditionEvent.violated(dependency, dependency.getDescription()));
                    }
                  }
                }
              });

  /** Rule 10. */
  static final ArchRule INFRASTRUCTURE_AVOIDS_WEB =
      noClasses()
          .that()
          .resideInAPackage(INFRASTRUCTURE)
          .should()
          .dependOnClassesThat()
          .resideInAPackage(WEB);

  /** Rule 11. The calculation of repeating dates knows nothing of items, so it stands alone. */
  static final ArchRule RECURRENCE_KNOWS_NOTHING_OF_ITEMS =
      classes()
          .that()
          .resideInAPackage(RECURRENCE)
          .should()
          .onlyDependOnClassesThat(
              JavaClass.Predicates.resideInAnyPackage(
                  "java..", RECURRENCE, "..getshitdone.shared"));

  /**
   * Rule 6. Looks at accesses, not only calls, so that a method reference such as {@code
   * Instant::now} is caught too.
   */
  static final ArchRule DOMAIN_IS_GIVEN_TIME_AND_IDS =
      noClasses()
          .that()
          .resideInAPackage(DOMAIN)
          .should()
          .accessTargetWhere(
              DescribedPredicate.describe(
                  "reads a clock or makes its own random values",
                  ArchitectureRules::readsClockOrRandom));

  static final ArchRule[] ALL = {
    DOMAIN_IS_PLAIN_JAVA,
    WEB_AVOIDS_PERSISTENCE,
    APPLICATION_AVOIDS_WEB_AND_PERSISTENCE,
    MODULES_EXPOSE_ONLY_THEIR_ROOT_PACKAGE,
    MODULES_FOLLOW_THE_ARROWS,
    MODULES_HAVE_NO_CYCLES,
    DOMAIN_IS_GIVEN_TIME_AND_IDS,
    REPOSITORIES_ASK_FOR_THE_OWNER_FIRST,
    APPLICATION_USES_LITTLE_OF_SPRING_AND_NO_HTTP,
    ROOT_PACKAGES_ARE_PLAIN_INTERFACES,
    INFRASTRUCTURE_AVOIDS_WEB,
    RECURRENCE_KNOWS_NOTHING_OF_ITEMS
  };

  private ArchitectureRules() {}

  private static String[] persistenceAnd(String... packages) {
    return Stream.concat(Stream.of(PERSISTENCE), Stream.of(packages)).toArray(String[]::new);
  }

  private static boolean readsClockOrRandom(JavaAccess<?> access) {
    var owner = access.getTargetOwner().getName();
    var method = access.getTarget().getName();
    // A constructor, called or referred to, is named "<init>".
    var constructor = method.equals("<init>");
    return (method.equals("now") && owner.startsWith("java.time."))
        || (method.equals("randomUUID") && owner.equals("java.util.UUID"))
        || (method.equals("currentTimeMillis") && owner.equals("java.lang.System"))
        || (method.startsWith("system") && owner.equals("java.time.Clock"))
        || (constructor && owner.equals("java.util.Date") && takesNothing(access))
        || (owner.equals("java.security.SecureRandom")
            && (constructor || method.startsWith("getInstance")));
  }

  private static boolean startsWithOwner(JavaMethod method) {
    var parameters = method.getRawParameterTypes();
    if (parameters.isEmpty()) {
      return false;
    }
    var first = parameters.getFirst();
    return first.getSimpleName().equals("OwnerId")
        && first.getPackageName().endsWith("getshitdone.shared");
  }

  private static boolean takesNothing(JavaAccess<?> access) {
    return access.getTarget() instanceof CodeUnitAccessTarget codeUnit
        && codeUnit.getRawParameterTypes().isEmpty();
  }

  private static DescribedPredicate<JavaClass> named(Set<String> names) {
    return DescribedPredicate.describe(
        "are one of " + names, type -> names.contains(type.getBaseComponentType().getName()));
  }

  /** Where a class sits: in a module's root package, {@code getshitdone.<module>}, or below it. */
  private record Place(String module, boolean isRootPackage) {

    private static final Pattern PACKAGE =
        Pattern.compile("(?:.*\\.)?getshitdone\\.(\\w+)(\\..+)?");

    /** Returns null for a class that is in no module, such as a library class. */
    static Place of(JavaClass type) {
      // The base component type, so that an array counts as its element class.
      var matcher = PACKAGE.matcher(type.getBaseComponentType().getPackageName());
      return matcher.matches() ? new Place(matcher.group(1), matcher.group(2) == null) : null;
    }
  }

  /** Checks every dependency that leaves one module for another. */
  private static ArchCondition<JavaClass> useOtherModulesOnlyIf(
      String description, BiPredicate<Place, Place> allowed) {
    return new ArchCondition<>(description) {
      @Override
      public void check(JavaClass origin, ConditionEvents events) {
        var from = Place.of(origin);
        if (from == null) {
          return;
        }
        for (Dependency dependency : origin.getDirectDependenciesFromSelf()) {
          var to = Place.of(dependency.getTargetClass());
          if (to != null && !to.module().equals(from.module()) && !allowed.test(from, to)) {
            events.add(SimpleConditionEvent.violated(dependency, dependency.getDescription()));
          }
        }
      }
    };
  }
}
