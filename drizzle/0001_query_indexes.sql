-- Query-pattern indexes for DeadZone.
-- Safe to apply repeatedly; primary-key and unique indexes already exist.

CREATE INDEX IF NOT EXISTS "players_callsign_idx"
  ON "players" ("callsign");

CREATE INDEX IF NOT EXISTS "players_xp_kills_idx"
  ON "players" ("xp" DESC, "kills" DESC);

CREATE INDEX IF NOT EXISTS "players_last_seen_idx"
  ON "players" ("last_seen_at" DESC);

CREATE INDEX IF NOT EXISTS "friendships_friend_id_idx"
  ON "friendships" ("friend_id");

CREATE INDEX IF NOT EXISTS "friendships_player_friend_idx"
  ON "friendships" ("player_id", "friend_id");

CREATE INDEX IF NOT EXISTS "player_challenges_player_id_idx"
  ON "player_challenges" ("player_id");

CREATE INDEX IF NOT EXISTS "rooms_public_status_updated_idx"
  ON "multiplayer_rooms" ("is_public", "status", "updated_at" DESC);

CREATE INDEX IF NOT EXISTS "rooms_public_mode_status_updated_idx"
  ON "multiplayer_rooms" ("is_public", "game_mode", "status", "updated_at" DESC);

CREATE INDEX IF NOT EXISTS "room_players_room_id_idx"
  ON "room_players" ("room_id");

CREATE INDEX IF NOT EXISTS "room_players_player_id_idx"
  ON "room_players" ("player_id");

CREATE INDEX IF NOT EXISTS "room_events_room_id_id_idx"
  ON "room_events" ("room_id", "id");

CREATE INDEX IF NOT EXISTS "match_history_room_code_idx"
  ON "match_history" ("room_code");

CREATE INDEX IF NOT EXISTS "match_history_created_at_idx"
  ON "match_history" ("created_at" DESC);
