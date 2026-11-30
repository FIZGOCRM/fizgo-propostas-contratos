"""Cria o primeiro acesso do sistema, ou redefine a senha esquecida, pelo Terminal.

Uso:  python3 criar_acesso.py
A senha é digitada sem aparecer na tela e nunca é gravada em texto puro.
Só funciona neste computador, porque mexe direto no arquivo .private/access.sqlite3.
"""
import getpass
import time

import access_control as ac


def pedir_senha():
    while True:
        senha = getpass.getpass('Nova senha (12 a 128 caracteres, não aparece ao digitar): ')
        try:
            ac.validate_password(senha)
        except ValueError as erro:
            print(erro)
            continue
        if getpass.getpass('Confirme a senha: ') != senha:
            print('As senhas não conferem. Tente de novo.')
            continue
        return senha


def main():
    with ac.database() as conn:
        conta = conn.execute('SELECT username FROM account WHERE id=1').fetchone()
    if conta:
        print(f'Já existe um acesso para o usuário "{conta[0]}".')
        if input('Quer redefinir a senha? (s/n): ').strip().lower() not in ('s', 'sim'):
            print('Nada foi alterado.')
            return
        usuario = conta[0]
    else:
        usuario = ac.validate_username(input('Usuário ou e-mail [admin]: ').strip() or 'admin')
    senha = pedir_senha()
    recuperacao = ac.new_recovery()
    with ac.database() as conn:
        if conta:
            conn.execute('UPDATE account SET password=?,recovery=?,updated=? WHERE id=1',
                         (ac.password_hash(senha), ac.recovery_digest(recuperacao), time.time()))
            conn.execute('DELETE FROM sessions')
            conn.execute('DELETE FROM attempts')
        else:
            conn.execute('INSERT INTO account VALUES (1,?,?,?,?)',
                         (usuario, ac.password_hash(senha), ac.recovery_digest(recuperacao), time.time()))
    print(f'\n{"Senha redefinida" if conta else "Acesso criado"} para o usuário "{usuario}".')
    print(f'Novo código de recuperação (guarde em lugar seguro): {recuperacao}')
    print('Agora entre em http://localhost:3005 com esse usuário e a nova senha.')


if __name__ == '__main__':
    main()
