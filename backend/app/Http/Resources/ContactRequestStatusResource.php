<?php

namespace App\Http\Resources;

use App\Enums\ContactRequestStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ContactRequestStatusResource extends JsonResource
{
    public static $wrap = 'data';

    public function __construct(protected readonly ContactRequestStatus $status)
    {
        parent::__construct($status);
    }

    /** @return array{code: string, name: string, is_terminal: bool} */
    #[\Override]
    public function toArray(Request $request): array
    {
        return [
            'code' => $this->status->value,
            'name' => $this->status->label(),
            'is_terminal' => $this->status->isTerminal(),
        ];
    }
}
