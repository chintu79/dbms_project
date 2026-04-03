-- ============================================================
--  NEXUS CHAT — MySQL Schema
--  DBMS Concepts Covered:
--    • Primary Keys, Foreign Keys, Unique, NOT NULL
--    • Many-to-Many (memberships), One-to-Many (messages)
--    • Indexes on hot query paths
--    • 3NF Normalization (no transitive deps)
--    • Row-level locking for group-join transactions
-- ============================================================

CREATE DATABASE IF NOT EXISTS nexus_chat
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE nexus_chat;

-- ────────────────────────────────────────────────────────────
-- TABLE: users
--   UNIQUE constraints on username + email (also indexed)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  username      VARCHAR(50)     NOT NULL,
  email         VARCHAR(120)    NOT NULL,
  password_hash VARCHAR(255)    NOT NULL,
  avatar_color  CHAR(7)         NOT NULL DEFAULT '#6366f1',
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE  KEY uq_username (username),
  UNIQUE  KEY uq_email    (email),
  INDEX   idx_username    (username),
  INDEX   idx_email       (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ────────────────────────────────────────────────────────────
-- TABLE: groups
--   max_members enforces the group-capacity business rule
--   created_by → FK to users (cascade delete)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `groups` (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name        VARCHAR(100)  NOT NULL,
  description TEXT,
  max_members SMALLINT UNSIGNED NOT NULL DEFAULT 50,
  created_by  INT UNSIGNED  NOT NULL,
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  INDEX  idx_group_name (name),
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ────────────────────────────────────────────────────────────
-- TABLE: memberships   (junction — resolves M:N users↔groups)
--   Composite PK prevents duplicate memberships
--   role ENUM: 'admin' | 'member'
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS memberships (
  user_id   INT UNSIGNED                  NOT NULL,
  group_id  INT UNSIGNED                  NOT NULL,
  role      ENUM('admin','member')        NOT NULL DEFAULT 'member',
  joined_at TIMESTAMP                     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (user_id, group_id),
  INDEX  idx_mem_group (group_id),
  INDEX  idx_mem_user  (user_id),

  CONSTRAINT fk_mem_user
    FOREIGN KEY (user_id)  REFERENCES users   (id) ON DELETE CASCADE,
  CONSTRAINT fk_mem_group
    FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ────────────────────────────────────────────────────────────
-- TABLE: messages
--   FK to users + groups (cascade on delete)
--   Composite index (group_id, created_at) → fast history fetch
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS messages (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  content    TEXT         NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  group_id   INT UNSIGNED NOT NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  INDEX  idx_msg_group_time (group_id, created_at),

  CONSTRAINT fk_msg_user
    FOREIGN KEY (user_id)  REFERENCES users   (id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_group
    FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ────────────────────────────────────────────────────────────
-- VIEW: v_group_stats
--   Pre-joins group + creator + member count + message count
--   Used by GET /groups for the dashboard listing
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW v_group_stats AS
SELECT
  g.id,
  g.name,
  g.description,
  g.max_members,
  g.created_at,
  u.username      AS creator_name,
  u.avatar_color  AS creator_color,
  COUNT(DISTINCT m.user_id)  AS member_count,
  COUNT(DISTINCT ms.id)      AS message_count
FROM `groups`   g
LEFT JOIN users       u  ON g.created_by = u.id
LEFT JOIN memberships m  ON g.id = m.group_id
LEFT JOIN messages    ms ON g.id = ms.group_id
GROUP BY
  g.id, g.name, g.description, g.max_members,
  g.created_at, u.username, u.avatar_color;


-- ────────────────────────────────────────────────────────────
-- PROCEDURE: sp_join_group
--   Wraps join logic in a transaction with FOR UPDATE locking
--   Prevents race-condition overflow past max_members
--   OUT p_result: 'OK' | 'FULL' | 'ALREADY' | 'NOT_FOUND'
-- ────────────────────────────────────────────────────────────
DELIMITER $$

CREATE PROCEDURE sp_join_group(
  IN  p_user_id  INT UNSIGNED,
  IN  p_group_id INT UNSIGNED,
  OUT p_result   VARCHAR(20)
)
BEGIN
  DECLARE v_max   SMALLINT UNSIGNED DEFAULT 0;
  DECLARE v_count INT      UNSIGNED DEFAULT 0;
  DECLARE v_dup   INT      UNSIGNED DEFAULT 0;

  START TRANSACTION;

  -- Lock the group row — prevents concurrent joins from racing
  SELECT max_members INTO v_max
  FROM `groups` WHERE id = p_group_id
  FOR UPDATE;

  IF v_max IS NULL THEN
    ROLLBACK;
    SET p_result = 'NOT_FOUND';
  ELSE
    SELECT COUNT(*) INTO v_dup
    FROM memberships
    WHERE user_id = p_user_id AND group_id = p_group_id;

    IF v_dup > 0 THEN
      ROLLBACK;
      SET p_result = 'ALREADY';
    ELSE
      SELECT COUNT(*) INTO v_count
      FROM memberships WHERE group_id = p_group_id;

      IF v_count >= v_max THEN
        ROLLBACK;
        SET p_result = 'FULL';
      ELSE
        INSERT INTO memberships (user_id, group_id, role)
        VALUES (p_user_id, p_group_id, 'member');
        COMMIT;
        SET p_result = 'OK';
      END IF;
    END IF;
  END IF;
END $$

DELIMITER ;