package com.getshitdone;

import static com.getshitdone.ArchitectureRules.ALL;
import static com.getshitdone.ArchitectureRules.APPLICATION_AVOIDS_WEB_AND_PERSISTENCE;
import static com.getshitdone.ArchitectureRules.APPLICATION_USES_LITTLE_OF_SPRING_AND_NO_HTTP;
import static com.getshitdone.ArchitectureRules.DOMAIN_IS_GIVEN_TIME_AND_IDS;
import static com.getshitdone.ArchitectureRules.DOMAIN_IS_PLAIN_JAVA;
import static com.getshitdone.ArchitectureRules.INFRASTRUCTURE_AVOIDS_WEB;
import static com.getshitdone.ArchitectureRules.MODULES_EXPOSE_ONLY_THEIR_ROOT_PACKAGE;
import static com.getshitdone.ArchitectureRules.MODULES_FOLLOW_THE_ARROWS;
import static com.getshitdone.ArchitectureRules.MODULES_HAVE_NO_CYCLES;
import static com.getshitdone.ArchitectureRules.RECURRENCE_KNOWS_NOTHING_OF_ITEMS;
import static com.getshitdone.ArchitectureRules.REPOSITORIES_ASK_FOR_THE_OWNER_FIRST;
import static com.getshitdone.ArchitectureRules.ROOT_PACKAGES_ARE_PLAIN_INTERFACES;
import static com.getshitdone.ArchitectureRules.WEB_AVOIDS_PERSISTENCE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;

import archfixtures.getshitdone.calendar.BadRoots;
import archfixtures.getshitdone.calendar.CalendarApi;
import archfixtures.getshitdone.calendar.CalendarUsingFeed;
import archfixtures.getshitdone.calendar.application.BadRepositories;
import archfixtures.getshitdone.calendar.application.BadServices;
import archfixtures.getshitdone.calendar.application.BadSpringServices;
import archfixtures.getshitdone.calendar.application.ItemRepository;
import archfixtures.getshitdone.calendar.application.ItemService;
import archfixtures.getshitdone.calendar.application.RequiresCallersTransaction;
import archfixtures.getshitdone.calendar.domain.BadDomain;
import archfixtures.getshitdone.calendar.domain.NamedJdkItem;
import archfixtures.getshitdone.calendar.domain.PlainItem;
import archfixtures.getshitdone.calendar.domain.SpringAwareItem;
import archfixtures.getshitdone.calendar.domain.recurrence.ItemAwareRule;
import archfixtures.getshitdone.calendar.domain.recurrence.PlainRule;
import archfixtures.getshitdone.calendar.infrastructure.ItemEntity;
import archfixtures.getshitdone.calendar.infrastructure.PeekingRepository;
import archfixtures.getshitdone.calendar.web.BadControllers;
import archfixtures.getshitdone.calendar.web.ItemController;
import archfixtures.getshitdone.calendar.web.ShortcutController;
import archfixtures.getshitdone.feed.FeedApi;
import archfixtures.getshitdone.feed.application.PeekingFeed;
import archfixtures.getshitdone.preferences.application.BadPreferencesRepository;
import archfixtures.getshitdone.shared.OwnerId;
import archfixtures.getshitdone.shared.SharedUsingModule;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchRule;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ArchitectureTest {

  private static final JavaClasses PRODUCTION =
      new ClassFileImporter()
          .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
          .importPackages("com.getshitdone");

  @Test
  void productionCodeObeysTheRules() {
    // A mistyped package above would let every rule pass by checking nothing.
    assertThat(PRODUCTION.contain(GetShitDoneApplication.class)).isTrue();

    // Some layers and modules do not exist yet. ArchUnit fails a rule that matches no class.
    assertAll(
        Stream.of(ALL)
            .map(rule -> (Executable) () -> rule.allowEmptyShould(true).check(PRODUCTION)));
  }

  /** Also proves that each rule below does not fail for just any class. */
  @Test
  void goodExamplesPassEveryRule() {
    var good =
        importing(
            OwnerId.class,
            CalendarApi.class,
            PlainItem.class,
            NamedJdkItem.class,
            PlainRule.class,
            ItemService.class,
            ItemRepository.class,
            RequiresCallersTransaction.class,
            ItemController.class,
            ItemEntity.class,
            FeedApi.class);

    assertAll(Stream.of(ALL).map(rule -> (Executable) () -> rule.check(good)));
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        SpringAwareItem.class,
        BadDomain.UsesSpringData.class,
        BadDomain.UsesAnotherSecurityClass.class
      })
  void domainUsingAFrameworkIsCaught(Class<?> offender) {
    assertCaught(DOMAIN_IS_PLAIN_JAVA, offender);
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        ShortcutController.class,
        BadControllers.UsesEntityManager.class,
        BadControllers.UsesEntity.class
      })
  void controllerReachingPersistenceIsCaught(Class<?> offender) {
    assertCaught(WEB_AVOIDS_PERSISTENCE, offender);
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        BadServices.UsesEntityManager.class,
        BadServices.UsesJpaRepository.class,
        BadServices.UsesEntity.class,
        BadServices.UsesController.class
      })
  void useCaseReachingWebOrPersistenceIsCaught(Class<?> offender) {
    assertCaught(APPLICATION_AVOIDS_WEB_AND_PERSISTENCE, offender);
  }

  @Test
  void useOfAnotherModulesInternalsIsCaught() {
    assertCaught(MODULES_EXPOSE_ONLY_THEIR_ROOT_PACKAGE, PeekingFeed.class);
  }

  @ParameterizedTest
  @ValueSource(classes = {CalendarUsingFeed.class, SharedUsingModule.class})
  void dependencyThatIsNotAnArrowIsCaught(Class<?> offender) {
    assertCaught(MODULES_FOLLOW_THE_ARROWS, offender);
  }

  @Test
  void cycleBetweenModulesIsCaught() {
    assertCaught(MODULES_HAVE_NO_CYCLES, CalendarUsingFeed.class, FeedApi.class, CalendarApi.class);
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        BadDomain.ReadsClock.class,
        BadDomain.ReadsClockByReference.class,
        BadDomain.MakesItsOwnId.class,
        BadDomain.MakesADateOfNow.class,
        BadDomain.MakesADateOfNowByReference.class,
        BadDomain.ReadsMillis.class,
        BadDomain.TakesTheUtcClock.class,
        BadDomain.TakesTheZonedClock.class,
        BadDomain.TakesAZoneClockByReference.class,
        BadDomain.MakesItsOwnRandom.class,
        BadDomain.MakesItsOwnRandomByReference.class,
        BadDomain.AsksForARandom.class,
        BadDomain.AsksForAStrongRandom.class
      })
  void domainReadingTheClockOrMakingIdsIsCaught(Class<?> offender) {
    assertCaught(DOMAIN_IS_GIVEN_TIME_AND_IDS, offender);
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        BadRepositories.FindsByIdAloneRepository.class,
        BadRepositories.TakesTheOwnerSecondRepository.class,
        BadRepositories.ListsEveryonesRepository.class,
        BadRepositories.InheritsSpringDataRepository.class,
        BadPreferencesRepository.class
      })
  void repositoryNotAskingForTheOwnerFirstIsCaught(Class<?> offender) {
    assertCaught(REPOSITORIES_ASK_FOR_THE_OWNER_FIRST, offender);
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        BadSpringServices.UsesAnotherSpringAnnotation.class,
        BadSpringServices.UsesAnotherSpringClass.class,
        BadSpringServices.UsesAnHttpStatus.class,
        BadSpringServices.UsesTheServletRequest.class,
        BadSpringServices.MakesHttpCalls.class
      })
  void useCaseUsingMoreOfSpringOrHttpIsCaught(Class<?> offender) {
    assertCaught(APPLICATION_USES_LITTLE_OF_SPRING_AND_NO_HTTP, offender);
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        BadRoots.UsesItsOwnSubPackage.class,
        BadRoots.UsesSpring.class,
        BadRoots.UsesJpa.class
      })
  void publicInterfaceReachingInwardsOrOutwardsIsCaught(Class<?> offender) {
    assertCaught(ROOT_PACKAGES_ARE_PLAIN_INTERFACES, offender);
  }

  @Test
  void infrastructureUsingTheWebLayerIsCaught() {
    assertCaught(INFRASTRUCTURE_AVOIDS_WEB, PeekingRepository.class);
  }

  @Test
  void recurrenceKnowingAboutItemsIsCaught() {
    assertCaught(RECURRENCE_KNOWS_NOTHING_OF_ITEMS, ItemAwareRule.class);
  }

  /**
   * The report must name the bad class, so that a rule failing for another reason does not count.
   * {@code others} are the classes the bad one needs beside it, as in a cycle.
   */
  private static void assertCaught(ArchRule rule, Class<?> offender, Class<?>... others) {
    var classes =
        importing(Stream.concat(Stream.of(offender), Stream.of(others)).toArray(Class[]::new));

    var result = rule.evaluate(classes);

    assertThat(result.hasViolation()).isTrue();
    assertThat(result.getFailureReport().toString()).contains(offender.getName());
  }

  private static JavaClasses importing(Class<?>... classes) {
    return new ClassFileImporter().importClasses(classes);
  }
}
