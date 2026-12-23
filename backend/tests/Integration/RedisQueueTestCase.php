<?php

namespace Tests\Integration;

use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;
use Tests\TestCase;

abstract class RedisQueueTestCase extends TestCase
{
    protected const QUEUE = 'default';

    /** @var list<string> */
    protected array $createdFiles = [];

    #[\Override]
    protected function setUp(): void
    {
        parent::setUp();

        $this->assertSame('redis', config('queue.default'));
        $this->assertSame('agatceramic_queue_test', config('database.connections.pgsql.database'));
        $this->assertSame('14', (string) config('database.redis.queue.database'));
        $this->assertSame('agatceramic-queue-test:', config('database.redis.options.prefix'));

        Redis::connection('queue')->flushdb();
    }

    #[\Override]
    protected function tearDown(): void
    {
        Redis::connection('queue')->flushdb();

        foreach ($this->createdFiles as $path) {
            Storage::disk('local')->delete($path);
        }

        parent::tearDown();
    }

    /** @return array<string, mixed> */
    protected function soleReadyPayload(): array
    {
        $payloads = $this->readyPayloads();
        $this->assertCount(1, $payloads);

        return $payloads[0];
    }

    /** @return list<array<string, mixed>> */
    protected function readyPayloads(): array
    {
        $payloads = Redis::connection('queue')->lrange('queues:'.self::QUEUE, 0, -1);

        return array_values(array_map(
            static fn (string $payload): array => json_decode($payload, true, 512, JSON_THROW_ON_ERROR),
            $payloads,
        ));
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  class-string  $expectedClass
     * @param  list<string|null>  $forbiddenValues
     */
    protected function assertIdentifierOnlyPayload(
        array $payload,
        string $expectedClass,
        string $identifierProperty,
        int $identifier,
        array $forbiddenValues,
    ): void {
        $this->assertSame($expectedClass, $payload['displayName'] ?? null);
        $command = $payload['data']['command'] ?? null;
        $this->assertIsString($command);
        $job = unserialize($command, ['allowed_classes' => [$expectedClass]]);
        $this->assertInstanceOf($expectedClass, $job);
        $this->assertSame($identifier, $job->{$identifierProperty});

        $rawPayload = json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        foreach ($forbiddenValues as $value) {
            if (is_string($value) && $value !== '') {
                $this->assertStringNotContainsString($value, $rawPayload);
            }
        }
    }

    protected function queueSize(): int
    {
        return Queue::connection('redis')->size(self::QUEUE);
    }

    protected function worker(int $maxTime = 30, ?int $maxJobs = null, bool $stopWhenEmpty = true): Process
    {
        $command = [
            PHP_BINARY, 'artisan', 'queue:work', 'redis', '--queue='.self::QUEUE,
            '--sleep=1', '--max-time='.$maxTime, '--memory=128', '--verbose',
        ];
        if ($stopWhenEmpty) {
            $command[] = '--stop-when-empty';
        }
        if ($maxJobs !== null) {
            $command[] = '--max-jobs='.$maxJobs;
        }

        return new Process($command, base_path(), ['MAIL_MAILER' => 'array'], null, $maxTime + 10);
    }

    protected function runWorker(bool $stopWhenEmpty = true, int $maxTime = 30, ?int $maxJobs = null): string
    {
        $process = $this->worker($maxTime, $maxJobs, $stopWhenEmpty);
        $process->run();
        $this->assertTrue($process->isSuccessful(), 'Queue worker exited unsuccessfully.');

        return $process->getOutput().$process->getErrorOutput();
    }
}
