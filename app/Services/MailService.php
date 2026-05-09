<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Mail;
use Webklex\PHPIMAP\Client;
use Webklex\PHPIMAP\ClientManager;
use Webklex\PHPIMAP\Folder;
use Webklex\PHPIMAP\Message;

class MailService
{
    /**
     * Open an IMAP client for the given user.
     */
    public function imapClient(User $user): Client
    {
        if (! $user->hasMailConfigured()) {
            throw new \RuntimeException('User has no IMAP credentials configured.');
        }

        $manager = new ClientManager();
        $client = $manager->make([
            'host' => $user->imap_host,
            'port' => $user->imap_port ?: 993,
            'encryption' => $user->imap_use_ssl ? 'ssl' : false,
            'validate_cert' => true,
            'username' => $user->imap_username,
            'password' => $user->imap_password,
            'protocol' => 'imap',
            'authentication' => null,
        ]);

        $client->connect();

        return $client;
    }

    /**
     * @return array<int, array{name: string, path: string, delimiter: string, no_select: bool, no_inferiors: bool, has_children: bool}>
     */
    public function listFolders(User $user): array
    {
        $client = $this->imapClient($user);
        $folders = $client->getFolders(false);

        $items = [];
        $this->collectFolders($folders, $items);

        $client->disconnect();

        return $items;
    }

    /**
     * @param iterable<Folder> $folders
     * @param array<int, array<string, mixed>> $items
     */
    private function collectFolders(iterable $folders, array &$items): void
    {
        foreach ($folders as $folder) {
            $items[] = [
                'name' => $folder->name,
                'path' => $folder->full_name,
                'delimiter' => $folder->delimiter ?? '/',
                'no_select' => (bool) ($folder->no_select ?? false),
                'has_children' => $folder->has_children ?? false,
            ];

            if (method_exists($folder, 'getChildren')) {
                $children = $folder->getChildren();
                if ($children && count($children) > 0) {
                    $this->collectFolders($children, $items);
                }
            }
        }
    }

    /**
     * Paginated message list (newest first).
     *
     * @return array{messages: array<int, array<string, mixed>>, total: int, page: int, per_page: int}
     */
    public function listMessages(User $user, string $folderPath, int $page = 1, int $perPage = 25, ?string $search = null): array
    {
        $client = $this->imapClient($user);
        $folder = $client->getFolderByPath($folderPath);

        if (! $folder) {
            $client->disconnect();
            throw new \RuntimeException("Folder not found: {$folderPath}");
        }

        $query = $folder->messages();

        if ($search !== null && trim($search) !== '') {
            $term = trim($search);
            // OR fallback: subject OR from OR body
            $query = $query->where([['SUBJECT', $term]])
                ->orWhere([['FROM', $term]]);
        } else {
            $query = $query->all();
        }

        $query = $query->setFetchOrder('desc')
            ->setFetchBody(false)
            ->setFetchFlags(true);

        $paginator = $query->paginate($perPage, $page, 'page', false);

        $messages = [];
        foreach ($paginator->items() as $message) {
            /** @var Message $message */
            $messages[] = $this->messagePreview($message);
        }

        $total = $paginator->total();

        $client->disconnect();

        return [
            'messages' => $messages,
            'total' => $total,
            'page' => $page,
            'per_page' => $perPage,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function messagePreview(Message $message): array
    {
        $from = $message->getFrom();
        $fromAddr = '';
        if (is_array($from) && count($from) > 0) {
            $first = $from[0];
            $fromAddr = $first->personal ? "{$first->personal} <{$first->mail}>" : (string) $first->mail;
        }

        $textPreview = (string) ($message->getTextBody() ?? '');
        $textPreview = trim(preg_replace('/\s+/', ' ', $textPreview) ?? '');
        if (mb_strlen($textPreview) > 200) {
            $textPreview = mb_substr($textPreview, 0, 200) . '…';
        }

        $flags = $message->getFlags();
        $flagsArr = [];
        if ($flags) {
            foreach ($flags as $flag) {
                $flagsArr[] = (string) $flag;
            }
        }

        return [
            'uid' => $message->getUid(),
            'message_id' => (string) $message->getMessageId(),
            'subject' => (string) ($message->getSubject() ?? ''),
            'from' => $fromAddr,
            'date' => $message->getDate() ? $message->getDate()->toIso8601String() : null,
            'snippet' => $textPreview,
            'seen' => in_array('Seen', $flagsArr, true) || in_array('\\Seen', $flagsArr, true),
            'flagged' => in_array('Flagged', $flagsArr, true) || in_array('\\Flagged', $flagsArr, true),
            'has_attachments' => $message->hasAttachments(),
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getMessage(User $user, string $folderPath, int $uid): ?array
    {
        $client = $this->imapClient($user);
        $folder = $client->getFolderByPath($folderPath);
        if (! $folder) {
            $client->disconnect();
            return null;
        }

        $message = $folder->query()->getMessageByUid($uid);
        if (! $message) {
            $client->disconnect();
            return null;
        }

        $from = $message->getFrom();
        $fromAddr = '';
        if (is_array($from) && count($from) > 0) {
            $first = $from[0];
            $fromAddr = $first->personal ? "{$first->personal} <{$first->mail}>" : (string) $first->mail;
        }

        $to = [];
        $toRaw = $message->getTo();
        if (is_array($toRaw)) {
            foreach ($toRaw as $addr) {
                $to[] = $addr->personal ? "{$addr->personal} <{$addr->mail}>" : (string) $addr->mail;
            }
        }

        $cc = [];
        $ccRaw = $message->getCc();
        if (is_array($ccRaw)) {
            foreach ($ccRaw as $addr) {
                $cc[] = $addr->personal ? "{$addr->personal} <{$addr->mail}>" : (string) $addr->mail;
            }
        }

        $attachments = [];
        $attCollection = $message->getAttachments();
        $i = 0;
        if ($attCollection) {
            foreach ($attCollection as $att) {
                $attachments[] = [
                    'index' => $i++,
                    'filename' => (string) ($att->getName() ?? "attachment-{$i}"),
                    'mime' => (string) ($att->getMimeType() ?? 'application/octet-stream'),
                    'size' => (int) ($att->getSize() ?? 0),
                ];
            }
        }

        // Mark as seen on read
        try {
            $message->setFlag('Seen');
        } catch (\Throwable) {
            // ignore
        }

        $result = [
            'uid' => $message->getUid(),
            'message_id' => (string) $message->getMessageId(),
            'subject' => (string) ($message->getSubject() ?? ''),
            'from' => $fromAddr,
            'to' => $to,
            'cc' => $cc,
            'date' => $message->getDate() ? $message->getDate()->toIso8601String() : null,
            'text' => (string) ($message->getTextBody() ?? ''),
            'html' => (string) ($message->getHTMLBody() ?? ''),
            'attachments' => $attachments,
        ];

        $client->disconnect();

        return $result;
    }

    /**
     * @return array{content: string, mime: string, filename: string}|null
     */
    public function getAttachment(User $user, string $folderPath, int $uid, int $index): ?array
    {
        $client = $this->imapClient($user);
        $folder = $client->getFolderByPath($folderPath);
        if (! $folder) {
            $client->disconnect();
            return null;
        }

        $message = $folder->query()->getMessageByUid($uid);
        if (! $message) {
            $client->disconnect();
            return null;
        }

        $att = $message->getAttachments()->get($index);
        if (! $att) {
            $client->disconnect();
            return null;
        }

        $result = [
            'content' => (string) $att->getContent(),
            'mime' => (string) ($att->getMimeType() ?? 'application/octet-stream'),
            'filename' => (string) ($att->getName() ?? "attachment-{$index}"),
        ];

        $client->disconnect();

        return $result;
    }

    public function setFlags(User $user, string $folderPath, int $uid, ?bool $seen, ?bool $flagged): bool
    {
        $client = $this->imapClient($user);
        $folder = $client->getFolderByPath($folderPath);
        if (! $folder) {
            $client->disconnect();
            return false;
        }

        $message = $folder->query()->getMessageByUid($uid);
        if (! $message) {
            $client->disconnect();
            return false;
        }

        if ($seen !== null) {
            $seen ? $message->setFlag('Seen') : $message->unsetFlag('Seen');
        }
        if ($flagged !== null) {
            $flagged ? $message->setFlag('Flagged') : $message->unsetFlag('Flagged');
        }

        $client->disconnect();
        return true;
    }

    public function deleteMessage(User $user, string $folderPath, int $uid): bool
    {
        $client = $this->imapClient($user);
        $folder = $client->getFolderByPath($folderPath);
        if (! $folder) {
            $client->disconnect();
            return false;
        }

        $message = $folder->query()->getMessageByUid($uid);
        if (! $message) {
            $client->disconnect();
            return false;
        }

        $message->delete();
        $folder->expunge();

        $client->disconnect();
        return true;
    }

    public function moveMessage(User $user, string $folderPath, int $uid, string $destPath): bool
    {
        $client = $this->imapClient($user);
        $folder = $client->getFolderByPath($folderPath);
        if (! $folder) {
            $client->disconnect();
            return false;
        }

        $message = $folder->query()->getMessageByUid($uid);
        if (! $message) {
            $client->disconnect();
            return false;
        }

        $message->move($destPath);

        $client->disconnect();
        return true;
    }

    /**
     * Send an email via the user's SMTP credentials.
     *
     * @param array<int, string> $to
     * @param array<int, string> $cc
     * @param array<int, string> $bcc
     */
    public function sendMail(User $user, array $to, array $cc, array $bcc, string $subject, string $body): void
    {
        if (empty($user->smtp_host) || empty($user->smtp_username) || empty($user->smtp_password)) {
            throw new \RuntimeException('User has no SMTP credentials configured.');
        }

        $cfg = config('mail');
        config([
            'mail.mailers.user_smtp' => [
                'transport' => 'smtp',
                'host' => $user->smtp_host,
                'port' => $user->smtp_port ?: 587,
                'encryption' => in_array($user->smtp_encryption, ['tls', 'ssl'], true) ? $user->smtp_encryption : null,
                'username' => $user->smtp_username,
                'password' => $user->smtp_password,
                'timeout' => 30,
            ],
            'mail.from' => [
                'address' => $user->email,
                'name' => $user->name,
            ],
        ]);

        $signature = $user->signature ?: '';
        $finalBody = $body;
        if ($signature !== '') {
            $finalBody .= "\n\n-- \n{$signature}";
        }

        $mailable = new \App\Mail\GenericMail($subject, $finalBody);

        Mail::mailer('user_smtp')
            ->to($to)
            ->cc($cc)
            ->bcc($bcc)
            ->send($mailable);
    }
}
