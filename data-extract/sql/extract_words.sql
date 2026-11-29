-- Finds the most common words in files with given extensions, along with
-- the most common lines of code where each word appears (its "context").
--
-- This is standard SQL. It reads the table produced by get_all_top_lines.sql
-- and expects these query parameters:
--
--   @extensions     ARRAY<STRING>  file extensions to look at, case sensitive
--   @ignore_symbols STRING         regular expression of symbols that separate words
--   @ignore_words   STRING         regular expression of license markers. Lines
--                                  that match it are ignored
--   @top_words      INT64          how many words to return
--   @top_lines      INT64          how many context lines to return for each word
--
-- ${LINES_TABLE} is replaced by extract_words.js with the name of the table.
--
-- The result has one row per word:
--
--   word | num_words | context: [{line, num_lines}, ...]
WITH language_lines AS (
  -- The same line can come from several extensions of one language (.h, .cpp)
  SELECT
    lines AS line,
    SUM(num_lines) AS num_lines
  FROM
    `${LINES_TABLE}`
  WHERE
    extension IN UNNEST(@extensions)
    -- ignore license lines
    AND NOT REGEXP_CONTAINS(LOWER(lines), @ignore_words)
  GROUP BY
    line
),
line_words AS (
  -- A word is counted once for every time it appears in a line, but the line
  -- itself is listed only once in the word's context.
  SELECT
    word,
    line,
    ANY_VALUE(num_lines) AS num_lines,
    COUNT(*) AS times_in_line
  FROM
    language_lines
  CROSS JOIN
    UNNEST(SPLIT(REGEXP_REPLACE(line, @ignore_symbols, ' '), ' ')) AS word
  WHERE
    word != '' -- ignore empty words
    AND NOT REGEXP_CONTAINS(word, r'^\d+$') -- ignore numbers
  GROUP BY
    word,
    line
),
popular AS (
  SELECT
    word,
    SUM(num_lines * times_in_line) AS num_words
  FROM
    line_words
  GROUP BY
    word
  ORDER BY
    num_words DESC,
    word
  LIMIT
    @top_words
)
SELECT
  popular.word,
  popular.num_words,
  -- the most common lines where this word appears
  ARRAY_AGG(
    STRUCT(line_words.line, line_words.num_lines)
    ORDER BY line_words.num_lines DESC, line_words.line
    LIMIT @top_lines
  ) AS context
FROM
  line_words
JOIN
  popular
ON
  popular.word = line_words.word
GROUP BY
  popular.word,
  popular.num_words
ORDER BY
  popular.num_words DESC,
  popular.word
