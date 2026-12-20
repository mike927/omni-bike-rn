// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_smiling_ken_ellis.sql';
import m0001 from './0001_odd_roughhouse.sql';
import m0002 from './0002_damp_ink.sql';
import m0003 from './0003_dark_mystique.sql';
import m0004 from './0004_regular_doctor_doom.sql';
import m0005 from './0005_slimy_saracen.sql';

export default {
  journal,
  migrations: {
    m0000,
    m0001,
    m0002,
    m0003,
    m0004,
    m0005,
  },
};
