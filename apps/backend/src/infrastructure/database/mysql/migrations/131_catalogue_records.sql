-- Persist catalogue drafts/history/settings. Product data stays in catalogue_products.
CREATE TABLE IF NOT EXISTS catalogue_records (
  id VARCHAR(100) PRIMARY KEY,
  record_json JSON NOT NULL,
  created_by CHAR(36) NOT NULL,
  passcode_hash VARCHAR(255) NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_catalogue_records_owner (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS catalogue_record_tokens (
  token VARCHAR(100) PRIMARY KEY,
  record_id VARCHAR(100) NOT NULL,
  FOREIGN KEY (record_id) REFERENCES catalogue_records(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
