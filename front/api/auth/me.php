<?php
// front/api/auth/me.php
declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require_method('GET');

$user = current_user();
if (!$user) {
    json_err('Не авторизовано', 401);
}

json_ok(['user' => $user]);
