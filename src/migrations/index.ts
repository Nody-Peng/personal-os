import * as migration_20261004_002942_initial from './20261004_002942_initial';
import * as migration_20261004_021630_journal from './20261004_021630_journal';
import * as migration_20261004_021657_journal_cleanup from './20261004_021657_journal_cleanup';
import * as migration_20261004_081129_habits from './20261004_081129_habits';
import * as migration_20261004_081233_habits_cleanup from './20261004_081233_habits_cleanup';
import * as migration_20261004_081253_week_theme_cleanup from './20261004_081253_week_theme_cleanup';
import * as migration_20261004_083930_notebooks from './20261004_083930_notebooks';
import * as migration_20261004_112651_notebooks_v2 from './20261004_112651_notebooks_v2';
import * as migration_20261004_112659_day_plan_cleanup from './20261004_112659_day_plan_cleanup';
import * as migration_20261005_152851_task_migrated_from_unique from './20261005_152851_task_migrated_from_unique';
import * as migration_20261005_153425_page_options from './20261005_153425_page_options';
import * as migration_20261007_082125_ux_batch from './20261007_082125_ux_batch';
import * as migration_20261009_054732_books from './20261009_054732_books';
import * as migration_20261009_063753_book_shelves_highlights from './20261009_063753_book_shelves_highlights';
import * as migration_20261011_145911_notebook_last_page from './20261011_145911_notebook_last_page';
import * as migration_20261025_050100_channel_checklist from './20261025_050100_channel_checklist';
import * as migration_20261028_144958_page_content_rev from './20261028_144958_page_content_rev';
import * as migration_20261101_132227_remove_channel from './20261101_132227_remove_channel';
import * as migration_20261111_060454_mcp_keys from './20261111_060454_mcp_keys';
import * as migration_20261111_064843_mcp_levels_activity from './20261111_064843_mcp_levels_activity';
import * as migration_20261129_071534_page_shares from './20261129_071534_page_shares';

export const migrations = [
  {
    up: migration_20261004_002942_initial.up,
    down: migration_20261004_002942_initial.down,
    name: '20261004_002942_initial',
  },
  {
    up: migration_20261004_021630_journal.up,
    down: migration_20261004_021630_journal.down,
    name: '20261004_021630_journal',
  },
  {
    up: migration_20261004_021657_journal_cleanup.up,
    down: migration_20261004_021657_journal_cleanup.down,
    name: '20261004_021657_journal_cleanup',
  },
  {
    up: migration_20261004_081129_habits.up,
    down: migration_20261004_081129_habits.down,
    name: '20261004_081129_habits',
  },
  {
    up: migration_20261004_081233_habits_cleanup.up,
    down: migration_20261004_081233_habits_cleanup.down,
    name: '20261004_081233_habits_cleanup',
  },
  {
    up: migration_20261004_081253_week_theme_cleanup.up,
    down: migration_20261004_081253_week_theme_cleanup.down,
    name: '20261004_081253_week_theme_cleanup',
  },
  {
    up: migration_20261004_083930_notebooks.up,
    down: migration_20261004_083930_notebooks.down,
    name: '20261004_083930_notebooks',
  },
  {
    up: migration_20261004_112651_notebooks_v2.up,
    down: migration_20261004_112651_notebooks_v2.down,
    name: '20261004_112651_notebooks_v2',
  },
  {
    up: migration_20261004_112659_day_plan_cleanup.up,
    down: migration_20261004_112659_day_plan_cleanup.down,
    name: '20261004_112659_day_plan_cleanup',
  },
  {
    up: migration_20261005_152851_task_migrated_from_unique.up,
    down: migration_20261005_152851_task_migrated_from_unique.down,
    name: '20261005_152851_task_migrated_from_unique',
  },
  {
    up: migration_20261005_153425_page_options.up,
    down: migration_20261005_153425_page_options.down,
    name: '20261005_153425_page_options',
  },
  {
    up: migration_20261007_082125_ux_batch.up,
    down: migration_20261007_082125_ux_batch.down,
    name: '20261007_082125_ux_batch',
  },
  {
    up: migration_20261009_054732_books.up,
    down: migration_20261009_054732_books.down,
    name: '20261009_054732_books',
  },
  {
    up: migration_20261009_063753_book_shelves_highlights.up,
    down: migration_20261009_063753_book_shelves_highlights.down,
    name: '20261009_063753_book_shelves_highlights',
  },
  {
    up: migration_20261011_145911_notebook_last_page.up,
    down: migration_20261011_145911_notebook_last_page.down,
    name: '20261011_145911_notebook_last_page',
  },
  {
    up: migration_20261025_050100_channel_checklist.up,
    down: migration_20261025_050100_channel_checklist.down,
    name: '20261025_050100_channel_checklist',
  },
  {
    up: migration_20261028_144958_page_content_rev.up,
    down: migration_20261028_144958_page_content_rev.down,
    name: '20261028_144958_page_content_rev',
  },
  {
    up: migration_20261101_132227_remove_channel.up,
    down: migration_20261101_132227_remove_channel.down,
    name: '20261101_132227_remove_channel',
  },
  {
    up: migration_20261111_060454_mcp_keys.up,
    down: migration_20261111_060454_mcp_keys.down,
    name: '20261111_060454_mcp_keys',
  },
  {
    up: migration_20261111_064843_mcp_levels_activity.up,
    down: migration_20261111_064843_mcp_levels_activity.down,
    name: '20261111_064843_mcp_levels_activity',
  },
  {
    up: migration_20261129_071534_page_shares.up,
    down: migration_20261129_071534_page_shares.down,
    name: '20261129_071534_page_shares'
  },
];
