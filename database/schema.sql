-- =============================================================
-- Hospital Management System (HMS) - MySQL 8 schema
-- Source: HMS-06 Database Design Document v0.1 (4 Dec 2026)
-- Prepared by: Chathura Lakshan
-- 31 tables, InnoDB, utf8mb4. Run on an empty database.
-- =============================================================

CREATE DATABASE IF NOT EXISTS hms
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hms;

SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------
-- 1. Security: roles, users, audit_logs
-- -------------------------------------------------------------
CREATE TABLE roles (
  role_id      TINYINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  role_name    VARCHAR(30) NOT NULL UNIQUE          -- Admin, Doctor, Nurse, Receptionist, LabStaff, Pharmacist, Accountant
) ENGINE=InnoDB;

CREATE TABLE users (
  user_id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  username         VARCHAR(50)  NOT NULL UNIQUE,
  password_hash    CHAR(60)     NOT NULL,           -- bcrypt
  full_name        VARCHAR(100) NOT NULL,
  email            VARCHAR(100) NULL,
  role_id          TINYINT UNSIGNED NOT NULL,
  is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
  failed_attempts  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until     DATETIME     NULL,
  last_login_at    DATETIME     NULL,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(role_id)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  audit_id     BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id      INT UNSIGNED NULL,
  action       ENUM('LOGIN','LOGOUT','LOGIN_FAILED','CREATE','UPDATE','DELETE','CANCEL') NOT NULL,
  table_name   VARCHAR(50)  NULL,
  record_id    VARCHAR(30)  NULL,
  old_values   JSON         NULL,
  new_values   JSON         NULL,
  ip_address   VARCHAR(45)  NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(user_id),
  INDEX idx_audit_user_date (user_id, created_at),
  INDEX idx_audit_table (table_name, record_id)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 2. People: departments, patients, patient_documents,
--    doctors, doctor_schedules, doctor_leaves, employees
-- -------------------------------------------------------------
CREATE TABLE departments (
  department_id  SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name           VARCHAR(80) NOT NULL UNIQUE,
  description    VARCHAR(255) NULL,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE patients (
  patient_id         INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  patient_code       CHAR(12)     NOT NULL UNIQUE,   -- P-YYYY-NNNNN (BR-01)
  full_name          VARCHAR(100) NOT NULL,
  date_of_birth      DATE         NOT NULL,
  gender             ENUM('Male','Female','Other') NOT NULL,
  nic                VARCHAR(12)  NULL UNIQUE,       -- optional for children
  phone              VARCHAR(15)  NOT NULL,
  address            VARCHAR(255) NULL,
  emergency_name     VARCHAR(100) NULL,
  emergency_phone    VARCHAR(15)  NULL,
  blood_group        ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NULL,
  allergies          VARCHAR(255) NULL,
  is_active          BOOLEAN      NOT NULL DEFAULT TRUE,  -- never deleted (BR-02)
  created_by         INT UNSIGNED NOT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_patients_creator FOREIGN KEY (created_by) REFERENCES users(user_id),
  INDEX idx_patients_name (full_name),
  INDEX idx_patients_phone (phone),
  INDEX idx_patients_dup (full_name, date_of_birth, phone)   -- duplicate check (PM-03)
) ENGINE=InnoDB;

CREATE TABLE patient_documents (
  document_id    INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  patient_id     INT UNSIGNED NOT NULL,
  visit_id       INT UNSIGNED NULL,                  -- set when attached to a visit (MR-07)
  title          VARCHAR(150) NOT NULL,
  file_path      VARCHAR(255) NOT NULL,              -- random name, outside web root
  mime_type      ENUM('application/pdf','image/jpeg','image/png') NOT NULL,
  file_size_kb   INT UNSIGNED NOT NULL,
  uploaded_by    INT UNSIGNED NOT NULL,
  uploaded_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_docs_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_docs_visit   FOREIGN KEY (visit_id)   REFERENCES visits(visit_id),
  CONSTRAINT fk_docs_user    FOREIGN KEY (uploaded_by) REFERENCES users(user_id),
  CONSTRAINT chk_docs_size CHECK (file_size_kb <= 5120)
) ENGINE=InnoDB;

CREATE TABLE doctors (
  doctor_id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id            INT UNSIGNED NOT NULL UNIQUE,
  department_id      SMALLINT UNSIGNED NOT NULL,
  full_name          VARCHAR(100) NOT NULL,
  specialisation     VARCHAR(100) NOT NULL,
  registration_no    VARCHAR(30)  NOT NULL UNIQUE,   -- medical council number
  phone              VARCHAR(15)  NOT NULL,
  email              VARCHAR(100) NULL,
  consultation_fee   DECIMAL(10,2) NOT NULL,
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_doctors_user FOREIGN KEY (user_id) REFERENCES users(user_id),
  CONSTRAINT fk_doctors_dept FOREIGN KEY (department_id) REFERENCES departments(department_id),
  CONSTRAINT chk_doctors_fee CHECK (consultation_fee >= 0)
) ENGINE=InnoDB;

CREATE TABLE doctor_schedules (
  schedule_id    INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  doctor_id      INT UNSIGNED NOT NULL,
  day_of_week    TINYINT UNSIGNED NOT NULL,          -- 1 = Monday ... 7 = Sunday
  start_time     TIME NOT NULL,
  end_time       TIME NOT NULL,
  slot_minutes   TINYINT UNSIGNED NOT NULL DEFAULT 15,
  CONSTRAINT fk_sched_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id),
  CONSTRAINT uq_sched UNIQUE (doctor_id, day_of_week, start_time),
  CONSTRAINT chk_sched_day CHECK (day_of_week BETWEEN 1 AND 7),
  CONSTRAINT chk_sched_time CHECK (end_time > start_time)
) ENGINE=InnoDB;

CREATE TABLE doctor_leaves (
  leave_id     INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  doctor_id    INT UNSIGNED NOT NULL,
  leave_date   DATE NOT NULL,
  reason       VARCHAR(150) NULL,
  CONSTRAINT fk_dleave_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id),
  CONSTRAINT uq_dleave UNIQUE (doctor_id, leave_date)
) ENGINE=InnoDB;

CREATE TABLE employees (
  employee_id     INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id         INT UNSIGNED NULL UNIQUE,          -- link to login (SM-08)
  department_id   SMALLINT UNSIGNED NOT NULL,
  full_name       VARCHAR(100) NOT NULL,
  nic             VARCHAR(12)  NOT NULL UNIQUE,
  designation     VARCHAR(60)  NOT NULL,
  phone           VARCHAR(15)  NOT NULL,
  email           VARCHAR(100) NULL,
  address         VARCHAR(255) NULL,
  joined_on       DATE NOT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_emp_user FOREIGN KEY (user_id) REFERENCES users(user_id),
  CONSTRAINT fk_emp_dept FOREIGN KEY (department_id) REFERENCES departments(department_id)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 3. Care: appointments, visits, vital_signs, prescriptions,
--    prescription_items
-- -------------------------------------------------------------
CREATE TABLE appointments (
  appointment_id   INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  patient_id       INT UNSIGNED NOT NULL,
  doctor_id        INT UNSIGNED NOT NULL,
  appt_date        DATE NOT NULL,
  slot_time        TIME NOT NULL,
  queue_no         SMALLINT UNSIGNED NOT NULL,
  is_walk_in       BOOLEAN NOT NULL DEFAULT FALSE,
  status           ENUM('Booked','CheckedIn','InConsultation','Completed','Cancelled','NoShow') NOT NULL DEFAULT 'Booked',
  cancel_reason    VARCHAR(255) NULL,
  active_slot      TINYINT AS (IF(status IN ('Cancelled','NoShow'), NULL, 1)) STORED,
  booked_by        INT UNSIGNED NOT NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_appt_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_appt_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id),
  CONSTRAINT fk_appt_user    FOREIGN KEY (booked_by)  REFERENCES users(user_id),
  -- BR-03: one live appointment per doctor slot; cancelled slots can be rebooked
  CONSTRAINT uq_appt_slot UNIQUE (doctor_id, appt_date, slot_time, active_slot),
  INDEX idx_appt_date_status (appt_date, status),
  INDEX idx_appt_patient (patient_id)
) ENGINE=InnoDB;

CREATE TABLE visits (
  visit_id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  patient_id        INT UNSIGNED NOT NULL,
  doctor_id         INT UNSIGNED NOT NULL,
  appointment_id    INT UNSIGNED NULL UNIQUE,        -- OPD visit (IP-09)
  admission_id      INT UNSIGNED NULL,               -- ward round (IPD)
  visit_type        ENUM('OPD','IPD') NOT NULL DEFAULT 'OPD',
  symptoms          TEXT NULL,
  diagnosis         TEXT NULL,
  treatment_notes   TEXT NULL,
  status            ENUM('Open','Completed') NOT NULL DEFAULT 'Open',  -- locked when Completed (BR-12)
  visit_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at      DATETIME NULL,
  CONSTRAINT fk_visit_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_visit_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id),
  CONSTRAINT fk_visit_appt    FOREIGN KEY (appointment_id) REFERENCES appointments(appointment_id),
  CONSTRAINT fk_visit_adm     FOREIGN KEY (admission_id) REFERENCES admissions(admission_id),
  INDEX idx_visit_patient (patient_id, visit_at)
) ENGINE=InnoDB;

CREATE TABLE vital_signs (
  vital_id       INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  visit_id       INT UNSIGNED NULL,
  admission_id   INT UNSIGNED NULL,
  bp_systolic    SMALLINT UNSIGNED NULL,
  bp_diastolic   SMALLINT UNSIGNED NULL,
  temperature_c  DECIMAL(4,1) NULL,
  pulse_bpm      SMALLINT UNSIGNED NULL,
  weight_kg      DECIMAL(5,1) NULL,
  height_cm      DECIMAL(5,1) NULL,
  notes          VARCHAR(500) NULL,                 -- nursing notes (IP-06)
  recorded_by    INT UNSIGNED NOT NULL,
  recorded_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_vital_visit FOREIGN KEY (visit_id) REFERENCES visits(visit_id),
  CONSTRAINT fk_vital_adm   FOREIGN KEY (admission_id) REFERENCES admissions(admission_id),
  CONSTRAINT fk_vital_user  FOREIGN KEY (recorded_by) REFERENCES users(user_id),
  CONSTRAINT chk_vital_link CHECK (visit_id IS NOT NULL OR admission_id IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE prescriptions (
  prescription_id  INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  visit_id         INT UNSIGNED NOT NULL,
  doctor_id        INT UNSIGNED NOT NULL,
  status           ENUM('Pending','PartiallyDispensed','Dispensed') NOT NULL DEFAULT 'Pending',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_presc_visit  FOREIGN KEY (visit_id)  REFERENCES visits(visit_id),
  CONSTRAINT fk_presc_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id),
  INDEX idx_presc_status (status, created_at)
) ENGINE=InnoDB;

CREATE TABLE prescription_items (
  item_id           INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  prescription_id   INT UNSIGNED NOT NULL,
  medicine_id       INT UNSIGNED NOT NULL,
  dose              VARCHAR(50)  NOT NULL,           -- e.g. 500 mg
  frequency         VARCHAR(50)  NOT NULL,           -- e.g. 3 times a day
  duration_days     SMALLINT UNSIGNED NOT NULL,
  quantity          INT UNSIGNED NOT NULL,
  quantity_dispensed INT UNSIGNED NOT NULL DEFAULT 0,
  instructions      VARCHAR(255) NULL,
  CONSTRAINT fk_pitem_presc FOREIGN KEY (prescription_id) REFERENCES prescriptions(prescription_id),
  CONSTRAINT fk_pitem_med   FOREIGN KEY (medicine_id) REFERENCES medicines(medicine_id),
  CONSTRAINT chk_pitem_qty CHECK (quantity > 0 AND quantity_dispensed <= quantity)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 4. Laboratory: lab_tests, lab_requests, lab_results
-- -------------------------------------------------------------
CREATE TABLE lab_tests (
  test_id        SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name           VARCHAR(100) NOT NULL UNIQUE,
  sample_type    VARCHAR(50)  NOT NULL,              -- Blood, Urine ...
  unit           VARCHAR(20)  NULL,
  normal_min     DECIMAL(10,2) NULL,
  normal_max     DECIMAL(10,2) NULL,
  price          DECIMAL(10,2) NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_test_price CHECK (price >= 0)
) ENGINE=InnoDB;

CREATE TABLE lab_requests (
  request_id      INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  visit_id        INT UNSIGNED NOT NULL,
  patient_id      INT UNSIGNED NOT NULL,
  doctor_id       INT UNSIGNED NOT NULL,
  sample_code     VARCHAR(20) NULL UNIQUE,           -- given at collection (BR-01)
  status          ENUM('Requested','SampleCollected','InProgress','Completed') NOT NULL DEFAULT 'Requested',
  requested_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  collected_at    DATETIME NULL,
  collected_by    INT UNSIGNED NULL,
  completed_at    DATETIME NULL,
  CONSTRAINT fk_lreq_visit   FOREIGN KEY (visit_id)   REFERENCES visits(visit_id),
  CONSTRAINT fk_lreq_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_lreq_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id),
  CONSTRAINT fk_lreq_user    FOREIGN KEY (collected_by) REFERENCES users(user_id),
  INDEX idx_lreq_status (status, requested_at)
) ENGINE=InnoDB;

CREATE TABLE lab_results (
  result_id      INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  request_id     INT UNSIGNED NOT NULL,
  test_id        SMALLINT UNSIGNED NOT NULL,
  result_value   VARCHAR(50) NULL,                   -- numeric or text result
  unit           VARCHAR(20) NULL,
  is_abnormal    BOOLEAN NULL,                       -- LB-06
  remarks        VARCHAR(255) NULL,
  price          DECIMAL(10,2) NOT NULL,             -- price on request day (BR-13)
  entered_by     INT UNSIGNED NULL,
  entered_at     DATETIME NULL,
  CONSTRAINT fk_lres_req  FOREIGN KEY (request_id) REFERENCES lab_requests(request_id),
  CONSTRAINT fk_lres_test FOREIGN KEY (test_id) REFERENCES lab_tests(test_id),
  CONSTRAINT fk_lres_user FOREIGN KEY (entered_by) REFERENCES users(user_id),
  CONSTRAINT uq_lres UNIQUE (request_id, test_id)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 5. Pharmacy: medicines, medicine_batches, dispenses,
--    dispense_items, stock_adjustments
-- -------------------------------------------------------------
CREATE TABLE medicines (
  medicine_id     INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name            VARCHAR(100) NOT NULL,
  generic_name    VARCHAR(100) NULL,
  form            ENUM('Tablet','Capsule','Syrup','Injection','Cream','Drops','Other') NOT NULL,
  strength        VARCHAR(30) NULL,
  unit_price      DECIMAL(10,2) NOT NULL,
  reorder_level   INT UNSIGNED NOT NULL DEFAULT 50,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_med UNIQUE (name, form, strength),
  CONSTRAINT chk_med_price CHECK (unit_price >= 0)
) ENGINE=InnoDB;

CREATE TABLE medicine_batches (
  batch_id        INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  medicine_id     INT UNSIGNED NOT NULL,
  batch_no        VARCHAR(30) NOT NULL,
  expiry_date     DATE NOT NULL,
  quantity_received INT UNSIGNED NOT NULL,
  quantity_on_hand  INT UNSIGNED NOT NULL,
  unit_cost       DECIMAL(10,2) NOT NULL,
  supplier        VARCHAR(100) NULL,
  received_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  received_by     INT UNSIGNED NOT NULL,
  CONSTRAINT fk_batch_med  FOREIGN KEY (medicine_id) REFERENCES medicines(medicine_id),
  CONSTRAINT fk_batch_user FOREIGN KEY (received_by) REFERENCES users(user_id),
  CONSTRAINT uq_batch UNIQUE (medicine_id, batch_no),
  CONSTRAINT chk_batch_qty CHECK (quantity_on_hand <= quantity_received),
  INDEX idx_batch_fefo (medicine_id, expiry_date)    -- first-expiry-first-out (BR-07)
) ENGINE=InnoDB;

CREATE TABLE dispenses (
  dispense_id      INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  prescription_id  INT UNSIGNED NULL,                -- NULL = over-the-counter sale (PH-11)
  patient_id       INT UNSIGNED NULL,
  dispensed_by     INT UNSIGNED NOT NULL,
  dispensed_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_disp_presc   FOREIGN KEY (prescription_id) REFERENCES prescriptions(prescription_id),
  CONSTRAINT fk_disp_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_disp_user    FOREIGN KEY (dispensed_by) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE dispense_items (
  dispense_item_id      INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  dispense_id           INT UNSIGNED NOT NULL,
  prescription_item_id  INT UNSIGNED NULL,
  batch_id              INT UNSIGNED NOT NULL,
  quantity              INT UNSIGNED NOT NULL,
  unit_price            DECIMAL(10,2) NOT NULL,      -- price on the day (BR-13)
  CONSTRAINT fk_ditem_disp  FOREIGN KEY (dispense_id) REFERENCES dispenses(dispense_id),
  CONSTRAINT fk_ditem_pitem FOREIGN KEY (prescription_item_id) REFERENCES prescription_items(item_id),
  CONSTRAINT fk_ditem_batch FOREIGN KEY (batch_id) REFERENCES medicine_batches(batch_id),
  CONSTRAINT chk_ditem_qty CHECK (quantity > 0)
) ENGINE=InnoDB;

CREATE TABLE stock_adjustments (
  adjustment_id   INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  batch_id        INT UNSIGNED NOT NULL,
  quantity_change INT NOT NULL,                      -- negative = removed
  reason          ENUM('Damaged','Returned','Expired','Correction') NOT NULL,
  note            VARCHAR(255) NULL,
  adjusted_by     INT UNSIGNED NOT NULL,
  adjusted_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_adj_batch FOREIGN KEY (batch_id) REFERENCES medicine_batches(batch_id),
  CONSTRAINT fk_adj_user  FOREIGN KEY (adjusted_by) REFERENCES users(user_id)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 6. Inpatient: wards, beds, admissions
-- -------------------------------------------------------------
CREATE TABLE wards (
  ward_id        SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name           VARCHAR(60) NOT NULL UNIQUE,
  ward_type      ENUM('General','Private','ICU','Maternity','Paediatric') NOT NULL,
  daily_rate     DECIMAL(10,2) NOT NULL,             -- bed charge per day (IP-08)
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_ward_rate CHECK (daily_rate >= 0)
) ENGINE=InnoDB;

CREATE TABLE beds (
  bed_id         INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ward_id        SMALLINT UNSIGNED NOT NULL,
  bed_no         VARCHAR(10) NOT NULL,
  status         ENUM('Available','Occupied','Maintenance') NOT NULL DEFAULT 'Available',
  CONSTRAINT fk_bed_ward FOREIGN KEY (ward_id) REFERENCES wards(ward_id),
  CONSTRAINT uq_bed UNIQUE (ward_id, bed_no)
) ENGINE=InnoDB;

CREATE TABLE admissions (
  admission_id      INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  patient_id        INT UNSIGNED NOT NULL,
  doctor_id         INT UNSIGNED NOT NULL,
  bed_id            INT UNSIGNED NOT NULL,
  admitted_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reason            VARCHAR(255) NOT NULL,
  discharged_at     DATETIME NULL,
  discharge_summary TEXT NULL,
  follow_up         VARCHAR(255) NULL,
  status            ENUM('Admitted','Discharged') NOT NULL DEFAULT 'Admitted',
  occupied_bed      INT UNSIGNED AS (IF(status = 'Admitted', bed_id, NULL)) STORED,
  CONSTRAINT fk_adm_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_adm_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id),
  CONSTRAINT fk_adm_bed     FOREIGN KEY (bed_id)     REFERENCES beds(bed_id),
  CONSTRAINT uq_adm_bed UNIQUE (occupied_bed),       -- BR-08: one admitted patient per bed
  INDEX idx_adm_status (status)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 7. Finance: bills, bill_items, payments
-- -------------------------------------------------------------
CREATE TABLE bills (
  bill_id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  invoice_no       CHAR(14) NULL UNIQUE,             -- INV-YYYY-NNNNN, set when invoiced (BL-04)
  patient_id       INT UNSIGNED NOT NULL,
  visit_id         INT UNSIGNED NULL,
  admission_id     INT UNSIGNED NULL,
  subtotal         DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount         DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount_reason  VARCHAR(255) NULL,
  total            DECIMAL(12,2) AS (subtotal - discount) STORED,
  amount_paid      DECIMAL(12,2) NOT NULL DEFAULT 0,
  status           ENUM('Unpaid','PartiallyPaid','Paid','Cancelled') NOT NULL DEFAULT 'Unpaid',
  cancel_reason    VARCHAR(255) NULL,
  invoiced_at      DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bill_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_bill_visit   FOREIGN KEY (visit_id)   REFERENCES visits(visit_id),
  CONSTRAINT fk_bill_adm     FOREIGN KEY (admission_id) REFERENCES admissions(admission_id),
  CONSTRAINT chk_bill_amounts CHECK (discount >= 0 AND discount <= subtotal AND amount_paid >= 0),
  INDEX idx_bill_status (status, created_at)
) ENGINE=InnoDB;

CREATE TABLE bill_items (
  bill_item_id   INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  bill_id        INT UNSIGNED NOT NULL,
  item_type      ENUM('Consultation','Laboratory','Pharmacy','Admission','Other') NOT NULL,
  description    VARCHAR(150) NOT NULL,
  quantity       INT UNSIGNED NOT NULL DEFAULT 1,
  unit_price     DECIMAL(10,2) NOT NULL,             -- price on the day (BR-13)
  amount         DECIMAL(12,2) AS (quantity * unit_price) STORED,
  source_table   VARCHAR(30) NULL,                   -- e.g. lab_results
  source_id      INT UNSIGNED NULL,
  created_by     INT UNSIGNED NOT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bitem_bill FOREIGN KEY (bill_id) REFERENCES bills(bill_id),
  CONSTRAINT fk_bitem_user FOREIGN KEY (created_by) REFERENCES users(user_id),
  CONSTRAINT uq_bitem_source UNIQUE (source_table, source_id),   -- a charge is billed once
  INDEX idx_bitem_type (item_type, created_at)
) ENGINE=InnoDB;

CREATE TABLE payments (
  payment_id     INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  bill_id        INT UNSIGNED NOT NULL,
  amount         DECIMAL(12,2) NOT NULL,
  method         ENUM('Cash','Card','BankTransfer') NOT NULL,
  reference_no   VARCHAR(50) NULL,
  received_by    INT UNSIGNED NOT NULL,
  paid_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_bill FOREIGN KEY (bill_id) REFERENCES bills(bill_id),
  CONSTRAINT fk_pay_user FOREIGN KEY (received_by) REFERENCES users(user_id),
  CONSTRAINT chk_pay_amount CHECK (amount > 0),
  INDEX idx_pay_date (paid_at)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 8. Staff: attendance, leaves
-- -------------------------------------------------------------
CREATE TABLE attendance (
  attendance_id  INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  employee_id    INT UNSIGNED NOT NULL,
  work_date      DATE NOT NULL,
  time_in        TIME NULL,
  time_out       TIME NULL,
  CONSTRAINT fk_att_emp FOREIGN KEY (employee_id) REFERENCES employees(employee_id),
  CONSTRAINT uq_att UNIQUE (employee_id, work_date)
) ENGINE=InnoDB;

CREATE TABLE leaves (
  leave_id       INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  employee_id    INT UNSIGNED NOT NULL,
  leave_type     ENUM('Annual','Casual','Sick','Other') NOT NULL,
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL,
  reason         VARCHAR(255) NULL,
  status         ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  decided_by     INT UNSIGNED NULL,
  CONSTRAINT fk_leave_emp  FOREIGN KEY (employee_id) REFERENCES employees(employee_id),
  CONSTRAINT fk_leave_user FOREIGN KEY (decided_by) REFERENCES users(user_id),
  CONSTRAINT chk_leave_dates CHECK (end_date >= start_date)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- -------------------------------------------------------------
-- Seed data: roles and first administrator
-- Password for 'admin' is set on first start by the server
-- (bcrypt hash written from the ADMIN_PASSWORD value in .env).
-- -------------------------------------------------------------
INSERT INTO roles (role_name) VALUES
  ('Admin'), ('Doctor'), ('Nurse'), ('Receptionist'),
  ('LabStaff'), ('Pharmacist'), ('Accountant');
