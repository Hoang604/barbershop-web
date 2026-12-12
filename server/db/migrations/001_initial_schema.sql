CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(15) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('ADMIN', 'BARBER', 'CUSTOMER') NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_users_phone_number (phone_number),
    UNIQUE KEY uq_users_id_role (id, role),
    KEY idx_users_role_active (role, is_active)
);

CREATE TABLE IF NOT EXISTS services (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    short_description VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    price BIGINT UNSIGNED NOT NULL,
    duration_minutes SMALLINT UNSIGNED NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_services_duration_positive CHECK (duration_minutes > 0),
    KEY idx_services_active (is_active)
);

CREATE TABLE IF NOT EXISTS shop_config (
    id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
    open_time TIME NOT NULL,
    close_time TIME NOT NULL,
    work_days SET('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN') NOT NULL,
    cancel_cutoff_minutes INT UNSIGNED NOT NULL DEFAULT 120,
    min_advance_booking_minutes INT UNSIGNED NOT NULL DEFAULT 30,
    max_advance_booking_days SMALLINT UNSIGNED NOT NULL DEFAULT 30,
    slot_step_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_shop_config_singleton CHECK (id = 1),
    CONSTRAINT chk_shop_config_hours CHECK (close_time > open_time),
    CONSTRAINT chk_shop_config_max_days CHECK (max_advance_booking_days > 0),
    CONSTRAINT chk_shop_config_slot_step CHECK (slot_step_minutes > 0)
);

CREATE TABLE IF NOT EXISTS shop_holidays (
    closed_date DATE PRIMARY KEY,
    reason VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS barber_shifts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    barber_id BIGINT UNSIGNED NOT NULL,
    barber_role ENUM('ADMIN', 'BARBER', 'CUSTOMER') NOT NULL DEFAULT 'BARBER',
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_barber_shifts_role CHECK (barber_role = 'BARBER'),
    CONSTRAINT chk_barber_shifts_time_range CHECK (end_time > start_time),
    CONSTRAINT fk_barber_shifts_barber
        FOREIGN KEY (barber_id, barber_role) REFERENCES users(id, role)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    KEY idx_barber_shifts_barber_time (barber_id, start_time, end_time)
);

CREATE TABLE IF NOT EXISTS bookings (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    booking_code VARCHAR(32) NOT NULL,
    barber_id BIGINT UNSIGNED NOT NULL,
    barber_role ENUM('ADMIN', 'BARBER', 'CUSTOMER') NOT NULL DEFAULT 'BARBER',
    -- NULL when booked by a Guest and not yet linked to a registered account
    customer_id BIGINT UNSIGNED NULL,
    customer_name VARCHAR(100) NOT NULL,
    customer_phone_number VARCHAR(15) NOT NULL,
    service_id BIGINT UNSIGNED NOT NULL,
    service_name VARCHAR(100) NOT NULL,
    service_price BIGINT UNSIGNED NOT NULL,
    duration_minutes SMALLINT UNSIGNED NOT NULL,
    status ENUM('CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'NO_SHOW', 'CANCELLED') NOT NULL DEFAULT 'CONFIRMED',
    start_time DATETIME NOT NULL,
    end_time DATETIME
        GENERATED ALWAYS AS (DATE_ADD(start_time, INTERVAL duration_minutes MINUTE)) STORED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_bookings_code (booking_code),
    CONSTRAINT chk_bookings_barber_role CHECK (barber_role = 'BARBER'),
    CONSTRAINT chk_bookings_duration_positive CHECK (duration_minutes > 0),
    CONSTRAINT fk_bookings_barber
        FOREIGN KEY (barber_id, barber_role) REFERENCES users(id, role)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_bookings_customer
        FOREIGN KEY (customer_id) REFERENCES users(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_bookings_service
        FOREIGN KEY (service_id) REFERENCES services(id)
        ON DELETE RESTRICT,
    KEY idx_bookings_barber_status_time (barber_id, status, start_time, end_time),
    KEY idx_bookings_phone_status_time (customer_phone_number, status, start_time, end_time),
    KEY idx_bookings_customer_status_time (customer_id, status, start_time, end_time)
);
