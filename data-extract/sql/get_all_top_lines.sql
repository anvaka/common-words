-- WARNING: THIS SCRIPT IS DATA INTENSIVE. IT READS ALMOST 3TB OF DATA, WHICH
-- IS BILLED BY BIGQUERY. READ BELOW.
--
-- This script fetches the content of every text file in the GitHub public
-- data set and groups it into a table:
--
-- lines | extension | num_lines
--
-- where
--  * lines - actual line of code, without leading/trailing spaces and tabs
--  * extension - file extension where this line appeared (case sensitive)
--  * num_lines - how many times this line was seen in the corpus
--
-- To keep the result small:
--  - Each line is trimmed (spaces and tabs are removed from the beginning and
--    the end of the line).
--  - Lines of 120 characters and longer are ignored: most likely they were not
--    written by a human (e.g. minified JavaScript).
--  - Lines that appear less than 11 times in the corpus are ignored.
--
-- Every unique file content is counted once per extension, no matter how many
-- repositories have a copy of it. Otherwise forks and vendored libraries would
-- dominate the results.
--
-- This is standard SQL. Run it with a destination table, clustered by
-- extension, so that per-language queries read only their own lines:
--
--   bq query --use_legacy_sql=false \
--     --destination_table <project>:<dataset>.all_lines_aggregated \
--     --clustering_fields extension \
--     --maximum_bytes_billed <limit> < sql/get_all_top_lines.sql
WITH file_extensions AS (
  -- The same content can be stored under several paths. We need each
  -- (content, extension) pair only once. Files without extension, and dot
  -- files like `.gitignore`, are ignored.
  SELECT DISTINCT
    id,
    REGEXP_EXTRACT(path, r'[^/]\.([^./]+)$') AS extension
  FROM
    `bigquery-public-data.github_repos.files`
  WHERE
    REGEXP_CONTAINS(path, r'[^/]\.[^./]+$')
),
all_lines AS (
  SELECT
    -- It's common in programming languages to have spaces/tabs at the
    -- start/end of the line, so we trim them.
    TRIM(line, ' \t') AS lines,
    f.extension
  FROM
    `bigquery-public-data.github_repos.contents` c
  JOIN
    file_extensions f
  ON
    f.id = c.id
  CROSS JOIN
    -- Lines are separated by \n, \r\n or \r. This also drops empty lines.
    UNNEST(REGEXP_EXTRACT_ALL(c.content, r'[^\r\n]+')) AS line
  WHERE
    c.binary IS FALSE -- we analyze text only
)
SELECT
  lines,
  extension,
  COUNT(*) AS num_lines
FROM
  all_lines
WHERE
  lines != ''
  AND CHAR_LENGTH(lines) < 120
GROUP BY
  lines,
  extension
HAVING
  num_lines > 10
