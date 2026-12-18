CREATE TABLE IF NOT EXISTS catalogue_workspace_records (
  kind VARCHAR(30) NOT NULL,
  id VARCHAR(100) NOT NULL,
  data_json JSON NOT NULL,
  created_by CHAR(36) NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  PRIMARY KEY (kind,id),
  INDEX idx_catalogue_workspace_creator (created_by)
);
CREATE TABLE IF NOT EXISTS catalogue_buyer_shortlists (
  catalogue_key VARCHAR(120) NOT NULL,
  visitor_id CHAR(36) NOT NULL,
  data_json JSON NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY(catalogue_key,visitor_id)
);
