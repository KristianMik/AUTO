    <?php
    require __DIR__.'/../_bootstrap.php';
    require_method('POST');
    $in = read_json();
    $email = strtolower(trim($in['email'] ?? ''));
    $pass = (string)($in['password'] ?? '');
    if(!filter_var($email, FILTER_VALIDATE_EMAIL)) json_err('Некоректний email');
    $pdo=db(); $st=$pdo->prepare('SELECT id,password_hash FROM users WHERE email=? LIMIT 1'); $st->execute([$email]); $row=$st->fetch();
    if(!$row || !password_verify($pass, $row['password_hash'])) json_err('Невірний email або пароль',401);
    $_SESSION['uid']=(int)$row['id']; $user=current_user(); json_ok(['user'=>$user]);
