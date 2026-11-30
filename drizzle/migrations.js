// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_jittery_captain_cross.sql';
import m0001 from './0001_active_timer_ticket_id.sql';
import m0002 from './0002_ticket_intervals.sql';
import m0003 from './0003_multi_active_timer.sql';
import m0004 from './0004_tag_color.sql';
import m0005 from './0005_oldest_ticket_date.sql';
import m0006 from './0006_pale_the_professor.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006
    }
  }
  