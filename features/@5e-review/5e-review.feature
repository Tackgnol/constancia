Feature: Consistent 5E preparation and play

  Game masters prepare 5E Events and character sheets with the same rules used in play.
  The Ember Vale demo keeps its campaign when moving between War Room modes.

  Scenario Outline: Meeting a 5E threshold resolves the prepared outcome
    Given a 5E <kind> Event with an outcome at 15 and no explicit comparison
    When the Event resolves a player score of 15
    Then the player receives the outcome

    Examples:
      | kind    |
      | test    |
      | insight |

  Scenario: A saving throw can be saved after changing from a skill check
    Given a 5E skill check prepared with Dexterity and Stealth
    When the game master changes it to a saving throw and submits it
    Then the Event saves without a hidden skill selection

  Scenario: Roll modifiers cannot be saved on an Insight Event
    Given a 5E Insight Event with an advantage roll modifier
    When the game master saves the Event
    Then Setup rejects the modifier with an explanation

  Scenario: Insight outcomes stay private for every character
    Given a 5E Insight Event with two characters and a public message block
    When the game master fires the Insight Event
    Then each qualifying character receives their private outcome
    And the public message is not repeated for each character

  Scenario: Lowering maximum hit points saves a consistent character sheet
    Given an editable 5E character with 40 current and 50 maximum hit points
    When the player lowers maximum hit points to 30 and saves
    Then both current and maximum hit points are saved as 30

  Scenario: Demo navigation stays in Ember Vale
    Given the Ember Vale demo is open
    When the game master visits each War Room mode
    Then every mode keeps the 5E campaign and its own channels
