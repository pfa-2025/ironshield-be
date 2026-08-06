export const schemaSql = `
CREATE TABLE IF NOT EXISTS events (
<<<<<<< HEAD
<<<<<<< ours
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  theme TEXT NOT NULL,
  title TEXT NOT NULL,
=======
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(255) NOT NULL UNIQUE,
  type VARCHAR(120) NOT NULL,
  theme VARCHAR(120) NOT NULL,
  title VARCHAR(255) NOT NULL,
>>>>>>> 5c31078 (db changes)
  description TEXT NOT NULL,
  details TEXT NOT NULL,
  learnings JSON NOT NULL,
  location VARCHAR(255) NOT NULL,
  meeting_provider VARCHAR(40) NOT NULL DEFAULT 'zoom',
  meeting_url TEXT,
  banner_image_url TEXT,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  capacity INT NOT NULL,
  accent_key VARCHAR(40) NOT NULL DEFAULT 'blue',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS thoughts (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(255) NOT NULL UNIQUE,
  category VARCHAR(120) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  published_at VARCHAR(120) NOT NULL,
  read_time VARCHAR(80) NOT NULL,
  author VARCHAR(120) NOT NULL,
  intro TEXT NOT NULL,
  sections JSON NOT NULL,
  banner_image_url TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id BIGINT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  notes TEXT,
  source_url VARCHAR(2048),
  status VARCHAR(40) NOT NULL DEFAULT 'registered',
  confirmation_email_status VARCHAR(40) NOT NULL DEFAULT 'pending',
  confirmation_email_sent_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_event_registration_email (event_id, email_normalized),
  CONSTRAINT fk_event_registrations_event
    FOREIGN KEY (event_id) REFERENCES events(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS appointment_requests (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  preferred_date DATE NOT NULL,
  preferred_time VARCHAR(80) NOT NULL,
  message TEXT,
  source_url VARCHAR(2048),
  status VARCHAR(40) NOT NULL DEFAULT 'requested',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS calendly_bookings (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  calendly_event_uri VARCHAR(512),
  calendly_invitee_uri VARCHAR(512),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  event_name VARCHAR(255) NOT NULL DEFAULT 'Calendly booking',
  scheduled_start_at DATETIME NOT NULL,
  scheduled_end_at DATETIME,
  timezone VARCHAR(120),
  location VARCHAR(255),
  message TEXT,
  source_url VARCHAR(2048),
  status VARCHAR(40) NOT NULL DEFAULT 'scheduled',
  raw_payload JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_content (
  content_key VARCHAR(120) PRIMARY KEY,
  content_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feedback_messages (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  message TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'new',
  source_url VARCHAR(2048),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS testimonial_submissions (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  role_label VARCHAR(120),
  quote TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'pending',
  source_url VARCHAR(2048),
  approved_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT,
  recipient_email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  provider VARCHAR(40) NOT NULL DEFAULT 'smtp',
  status VARCHAR(40) NOT NULL,
  error_message TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME,
  CONSTRAINT fk_email_logs_registration
    FOREIGN KEY (registration_id) REFERENCES event_registrations(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_documents (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  folder_name VARCHAR(80) NOT NULL DEFAULT 'General',
  stored_filename VARCHAR(255) NOT NULL UNIQUE,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL,
  uploaded_by VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
<<<<<<< HEAD

ALTER TABLE events ADD COLUMN IF NOT EXISTS banner_image_url TEXT;
ALTER TABLE thoughts ADD COLUMN IF NOT EXISTS banner_image_url TEXT;
ALTER TABLE admin_documents ADD COLUMN IF NOT EXISTS folder_name TEXT NOT NULL DEFAULT 'General';
=======
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(255) NOT NULL UNIQUE,
  type VARCHAR(120) NOT NULL,
  theme VARCHAR(120) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  details TEXT NOT NULL,
  learnings JSON NOT NULL,
  location VARCHAR(255) NOT NULL,
  meeting_provider VARCHAR(40) NOT NULL DEFAULT 'zoom',
  meeting_url TEXT,
  banner_image_url TEXT,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  capacity INT NOT NULL,
  accent_key VARCHAR(40) NOT NULL DEFAULT 'blue',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS thoughts (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(255) NOT NULL UNIQUE,
  category VARCHAR(120) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  published_at VARCHAR(120) NOT NULL,
  read_time VARCHAR(80) NOT NULL,
  author VARCHAR(120) NOT NULL,
  intro TEXT NOT NULL,
  sections JSON NOT NULL,
  banner_image_url TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id BIGINT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  notes TEXT,
  source_url VARCHAR(2048),
  status VARCHAR(40) NOT NULL DEFAULT 'registered',
  confirmation_email_status VARCHAR(40) NOT NULL DEFAULT 'pending',
  confirmation_email_sent_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_event_registration_email (event_id, email_normalized),
  CONSTRAINT fk_event_registrations_event
    FOREIGN KEY (event_id) REFERENCES events(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS appointment_requests (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  preferred_date DATE NOT NULL,
  preferred_time VARCHAR(80) NOT NULL,
  message TEXT,
  source_url VARCHAR(2048),
  status VARCHAR(40) NOT NULL DEFAULT 'requested',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS calendly_bookings (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  calendly_event_uri VARCHAR(512),
  calendly_invitee_uri VARCHAR(512),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  event_name VARCHAR(255) NOT NULL DEFAULT 'Calendly booking',
  scheduled_start_at DATETIME NOT NULL,
  scheduled_end_at DATETIME,
  timezone VARCHAR(120),
  location VARCHAR(255),
  message TEXT,
  source_url VARCHAR(2048),
  status VARCHAR(40) NOT NULL DEFAULT 'scheduled',
  raw_payload JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_content (
  content_key VARCHAR(120) PRIMARY KEY,
  content_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feedback_messages (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  message TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'new',
  source_url VARCHAR(2048),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS testimonial_submissions (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL,
  role_label VARCHAR(120),
  quote TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'pending',
  source_url VARCHAR(2048),
  approved_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT,
  recipient_email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  provider VARCHAR(40) NOT NULL DEFAULT 'smtp',
  status VARCHAR(40) NOT NULL,
  error_message TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME,
  CONSTRAINT fk_email_logs_registration
    FOREIGN KEY (registration_id) REFERENCES event_registrations(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_documents (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  folder_name VARCHAR(80) NOT NULL DEFAULT 'General',
  stored_filename VARCHAR(255) NOT NULL UNIQUE,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL,
  uploaded_by VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
>>>>>>> theirs
=======
>>>>>>> 5c31078 (db changes)
`
