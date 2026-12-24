-- =============================================================
-- HMS sample data for testing (Increment 2). Run AFTER schema.sql
-- and AFTER the server has started once (so the admin exists).
-- Every sample login below has the password:  Test1234
-- Do not load this file on a real hospital server.
-- =============================================================
USE hms;
SET @pw = '$2a$10$WDdfT62OFNrIeGefgMzLtOZfRptASByiRv.k1.xCbuWLQcZZfiazK';

-- Staff logins
INSERT INTO users (username, password_hash, full_name, role_id) VALUES
  ('reception1', @pw, 'Sanduni Jayasinghe', (SELECT role_id FROM roles WHERE role_name = 'Receptionist')),
  ('nurse1',     @pw, 'Ishara Wickramasinghe', (SELECT role_id FROM roles WHERE role_name = 'Nurse')),
  ('lab1',       @pw, 'Ruwan Bandara', (SELECT role_id FROM roles WHERE role_name = 'LabStaff')),
  ('pharm1',     @pw, 'Dilani Herath', (SELECT role_id FROM roles WHERE role_name = 'Pharmacist')),
  ('acc1',       @pw, 'Nuwan Rajapaksha', (SELECT role_id FROM roles WHERE role_name = 'Accountant'));

-- Departments
INSERT INTO departments (name, description) VALUES
  ('General Medicine', 'Outpatient general consultations'),
  ('Paediatrics', 'Children up to 14 years'),
  ('Cardiology', 'Heart and blood vessels');

-- Doctors, each with a login (role Doctor)
INSERT INTO users (username, password_hash, full_name, role_id) VALUES
  ('dr.perera',   @pw, 'Dr. Anil Perera',      (SELECT role_id FROM roles WHERE role_name = 'Doctor')),
  ('dr.fernando', @pw, 'Dr. Nadeesha Fernando', (SELECT role_id FROM roles WHERE role_name = 'Doctor')),
  ('dr.silva',    @pw, 'Dr. Ravindu Silva',    (SELECT role_id FROM roles WHERE role_name = 'Doctor'));

INSERT INTO doctors (user_id, department_id, full_name, specialisation, registration_no, phone, email, consultation_fee) VALUES
  ((SELECT user_id FROM users WHERE username = 'dr.perera'),   (SELECT department_id FROM departments WHERE name = 'General Medicine'),
   'Dr. Anil Perera', 'General Physician', 'SLMC-10234', '0771234501', NULL, 1500.00),
  ((SELECT user_id FROM users WHERE username = 'dr.fernando'), (SELECT department_id FROM departments WHERE name = 'Paediatrics'),
   'Dr. Nadeesha Fernando', 'Paediatrician', 'SLMC-11876', '0771234502', NULL, 2000.00),
  ((SELECT user_id FROM users WHERE username = 'dr.silva'),    (SELECT department_id FROM departments WHERE name = 'Cardiology'),
   'Dr. Ravindu Silva', 'Cardiologist', 'SLMC-09451', '0771234503', NULL, 3500.00);

-- Weekly schedules (1 = Monday ... 7 = Sunday), 15-minute slots
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes)
SELECT d.doctor_id, w.day, '08:00', '12:00', 15 FROM doctors d
  JOIN (SELECT 1 AS day UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6) w
 WHERE d.registration_no = 'SLMC-10234';
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes)
SELECT d.doctor_id, w.day, '16:00', '19:00', 15 FROM doctors d
  JOIN (SELECT 1 AS day UNION SELECT 3 UNION SELECT 5) w
 WHERE d.registration_no = 'SLMC-10234';
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes)
SELECT d.doctor_id, w.day, '09:00', '13:00', 20 FROM doctors d
  JOIN (SELECT 1 AS day UNION SELECT 2 UNION SELECT 4 UNION SELECT 6) w
 WHERE d.registration_no = 'SLMC-11876';
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes)
SELECT d.doctor_id, w.day, '17:00', '21:00', 20 FROM doctors d
  JOIN (SELECT 2 AS day UNION SELECT 4) w
 WHERE d.registration_no = 'SLMC-09451';

-- Patients
INSERT INTO patients (patient_code, full_name, date_of_birth, gender, nic, phone, address, blood_group, allergies, created_by) VALUES
  ('P-2026-00001', 'Kamal Silva',        '1985-04-12', 'Male',   '198510312345', '0712345678', 'No. 12, Main Street, Malabe', 'O+',  'Penicillin', 1),
  ('P-2026-00002', 'Nimali Fernando',    '1992-06-20', 'Female', '199267201234', '0771239876', 'No. 45, Temple Road, Kaduwela', 'A+', NULL, 1),
  ('P-2026-00003', 'Sahan Perera',       '2016-09-03', 'Male',   NULL,           '0761112233', 'No. 7, Lake Road, Battaramulla', 'B+', NULL, 1),
  ('P-2026-00004', 'Chamari Dissanayake','1978-01-28', 'Female', '785282345V',   '0703334455', 'No. 3, Station Road, Kottawa', 'AB-', 'Aspirin', 1),
  ('P-2026-00005', 'Lahiru Gunawardena', '2001-11-15', 'Male',   '200132001122', '0789998877', 'No. 88, High Level Road, Maharagama', NULL, NULL, 1);

-- ---------- Increment 3: medicines (for prescribing) and lab tests ----------
INSERT INTO medicines (name, generic_name, form, strength, unit_price, reorder_level) VALUES
  ('Paracetamol', 'Paracetamol', 'Tablet', '500 mg', 3.50, 500),
  ('Amoxicillin', 'Amoxicillin', 'Capsule', '250 mg', 12.00, 200),
  ('Metformin', 'Metformin', 'Tablet', '500 mg', 6.00, 300),
  ('Amlodipine', 'Amlodipine', 'Tablet', '5 mg', 8.50, 200),
  ('Omeprazole', 'Omeprazole', 'Capsule', '20 mg', 10.00, 200),
  ('Salbutamol Inhaler', 'Salbutamol', 'Other', '100 mcg', 650.00, 20),
  ('Cetirizine', 'Cetirizine', 'Tablet', '10 mg', 4.00, 200),
  ('ORS', 'Oral rehydration salts', 'Other', '20.5 g', 45.00, 100),
  ('Paracetamol Syrup', 'Paracetamol', 'Syrup', '120 mg/5 ml', 180.00, 50),
  ('Atorvastatin', 'Atorvastatin', 'Tablet', '10 mg', 15.00, 200);

INSERT INTO lab_tests (name, sample_type, unit, normal_min, normal_max, price) VALUES
  ('Fasting Blood Sugar', 'Blood', 'mg/dL', 70, 100, 400.00),
  ('Haemoglobin', 'Blood', 'g/dL', 12, 17, 350.00),
  ('White Blood Cell Count', 'Blood', '10^3/uL', 4, 11, 450.00),
  ('Serum Creatinine', 'Blood', 'mg/dL', 0.6, 1.3, 600.00),
  ('Total Cholesterol', 'Blood', 'mg/dL', NULL, 200, 750.00),
  ('Urine Full Report', 'Urine', NULL, NULL, NULL, 500.00);

-- ---------- Increment 4: stock batches (run after the Increment 3 medicines) ----------
-- Two Paracetamol batches show first-expiry-first-out; Amlodipine is low; one Cetirizine batch expires soon.
INSERT INTO medicine_batches (medicine_id, batch_no, expiry_date, quantity_received, quantity_on_hand, unit_cost, supplier, received_by)
SELECT m.medicine_id, x.batch_no, DATE_ADD(CURDATE(), INTERVAL x.days DAY), x.qty, x.qty, x.cost, x.supplier,
       (SELECT user_id FROM users WHERE username = 'pharm1')
  FROM (
    SELECT 'Paracetamol' AS name, 'PCM-2401' AS batch_no, 120 AS days, 40 AS qty, 2.10 AS cost, 'State Pharmaceuticals' AS supplier
    UNION ALL SELECT 'Paracetamol', 'PCM-2405', 400, 1000, 2.00, 'State Pharmaceuticals'
    UNION ALL SELECT 'Amoxicillin', 'AMX-1187', 300, 500, 7.50, 'Hemas Pharma'
    UNION ALL SELECT 'Metformin', 'MET-3302', 365, 800, 3.20, 'State Pharmaceuticals'
    UNION ALL SELECT 'Amlodipine', 'AML-0912', 250, 60, 5.00, 'Hemas Pharma'
    UNION ALL SELECT 'Omeprazole', 'OMP-5521', 200, 400, 6.00, 'George Steuart Health'
    UNION ALL SELECT 'Salbutamol Inhaler', 'SAL-0077', 500, 30, 480.00, 'George Steuart Health'
    UNION ALL SELECT 'Cetirizine', 'CTZ-4410', 20, 150, 2.50, 'Hemas Pharma'
    UNION ALL SELECT 'Cetirizine', 'CTZ-4520', 380, 300, 2.40, 'Hemas Pharma'
    UNION ALL SELECT 'ORS', 'ORS-1010', 600, 200, 30.00, 'State Pharmaceuticals'
    UNION ALL SELECT 'Paracetamol Syrup', 'PCS-0301', 180, 80, 120.00, 'State Pharmaceuticals'
    UNION ALL SELECT 'Atorvastatin', 'ATV-7781', 420, 500, 9.00, 'Hemas Pharma'
  ) x JOIN medicines m ON m.name = x.name;

-- ---------- Increment 5: wards, beds, employees ----------
INSERT INTO wards (name, ward_type, daily_rate) VALUES
  ('Ward 1 - General (Male)', 'General', 2500.00),
  ('Ward 2 - General (Female)', 'General', 2500.00),
  ('Private Rooms', 'Private', 8000.00),
  ('ICU', 'ICU', 25000.00);
INSERT INTO beds (ward_id, bed_no)
  SELECT w.ward_id, CONCAT(n.prefix, n.no) FROM wards w
  JOIN (SELECT 'B' prefix, 1 no UNION SELECT 'B',2 UNION SELECT 'B',3 UNION SELECT 'B',4 UNION SELECT 'B',5 UNION SELECT 'B',6) n
  WHERE w.name LIKE 'Ward%';
INSERT INTO beds (ward_id, bed_no) SELECT ward_id, 'R1' FROM wards WHERE name = 'Private Rooms'
  UNION ALL SELECT ward_id, 'R2' FROM wards WHERE name = 'Private Rooms'
  UNION ALL SELECT ward_id, 'R3' FROM wards WHERE name = 'Private Rooms'
  UNION ALL SELECT ward_id, 'ICU1' FROM wards WHERE name = 'ICU'
  UNION ALL SELECT ward_id, 'ICU2' FROM wards WHERE name = 'ICU';

INSERT INTO employees (user_id, department_id, full_name, nic, designation, phone, email, joined_on)
  SELECT u.user_id, (SELECT department_id FROM departments WHERE name = 'General Medicine'), u.full_name, x.nic, x.designation, x.phone, NULL, x.joined
    FROM users u JOIN (
      SELECT 'reception1' un, '199512345678' nic, 'Receptionist' designation, '0771112233' phone, '2024-01-15' joined UNION ALL
      SELECT 'nurse1', '199623456789', 'Nursing Officer', '0772223344', '2023-06-01' UNION ALL
      SELECT 'lab1', '199134567890', 'Medical Laboratory Technologist', '0773334455', '2022-03-10' UNION ALL
      SELECT 'pharm1', '199445678901', 'Pharmacist', '0774445566', '2023-09-20' UNION ALL
      SELECT 'acc1', '198956789012', 'Accountant', '0775556677', '2021-11-01') x ON x.un = u.username;
INSERT INTO employees (department_id, full_name, nic, designation, phone, joined_on)
  SELECT department_id, 'Kamal Gunawardena', '198267890123', 'Hospital Attendant', '0776667788', '2020-05-04' FROM departments WHERE name = 'General Medicine';
