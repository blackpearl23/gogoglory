<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Dikirim saat "lupa password" diminta untuk akun yang hanya masuk dengan Google.
 */
class GoogleAccountNotice extends Notification
{
    use Queueable;

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $frontend = rtrim(explode(',', (string) config('app.frontend_url'))[0], '/');

        return (new MailMessage)
            ->subject('Akun GoGoGlory-mu masuk dengan Google')
            ->line('Kami menerima permintaan reset password untuk akun ini.')
            ->line('Akun ini masuk dengan Google, jadi tidak punya password. Masuk saja dengan tombol "Lanjutkan dengan Google".')
            ->action('Masuk ke GoGoGlory', $frontend.'/login')
            ->line('Kalau kamu ingin juga bisa masuk dengan email, buat password di menu Akun → Metode masuk.');
    }
}
