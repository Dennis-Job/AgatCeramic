<?php

namespace App\Http\Resources;

use App\Enums\ContactRequestStatus;
use Illuminate\Http\Request;

class ContactWorkflowStatusResource extends ContactRequestStatusResource
{
    /** @return array{code: string, name: string, is_terminal: bool, allowed_transitions: list<string>} */
    #[\Override]
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'allowed_transitions' => array_map(
                static fn (ContactRequestStatus $target): string => $target->value,
                $this->status->allowedTransitions(),
            ),
        ];
    }
}
