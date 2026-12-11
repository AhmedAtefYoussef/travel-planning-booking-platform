'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useForm, type UseFormRegister } from 'react-hook-form';
import { DiscardChangesLink } from '@/shared/forms/discard-changes-link';
import { useSave } from '@/shared/forms/use-save';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { createRoom, updateRoom } from '../api/mutations';
import {
  newRoomSchema,
  roomDetailsSchema,
  toMajorText,
  toRoomNumbers,
  type NewRoomInput,
  type NewRoomValues,
  type RoomDetailsInput,
  type RoomDetailsValues,
} from '../model/rooms';

type Errors = Partial<Record<keyof NewRoomInput, { message?: string }>>;

/** Beds, guests and price: shared by the add and edit forms. */
function NumberFields({
  register,
  errors,
  currency,
}: {
  register: UseFormRegister<NewRoomInput>;
  errors: Errors;
  currency: string;
}) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-3">
      <FormField label="Beds" required error={errors.beds?.message}>
        {(props) => (
          <Input inputMode="numeric" {...props} {...register('beds')} />
        )}
      </FormField>
      <FormField
        label="Sleeps at most"
        required
        hint="Guests, adults and children"
        error={errors.maxOccupancy?.message}
      >
        {(props) => (
          <Input inputMode="numeric" {...props} {...register('maxOccupancy')} />
        )}
      </FormField>
      <FormField
        label={`Price per night (${currency})`}
        required
        hint="New bookings only; existing ones keep their price."
        error={errors.price?.message}
      >
        {(props) => (
          <Input inputMode="decimal" {...props} {...register('price')} />
        )}
      </FormField>
    </div>
  );
}

/** HTL-03: add a room. It starts active with no bookable dates; the next page adds them. */
export function NewRoomForm({
  hotelId,
  currency,
  roomsHref,
}: {
  hotelId: string;
  currency: string;
  roomsHref: string;
}) {
  const router = useRouter();
  const form = useForm<NewRoomInput, unknown, NewRoomValues>({
    defaultValues: {
      number: '',
      type: '',
      beds: '1',
      maxOccupancy: '2',
      price: '',
    },
    resolver: zodResolver(newRoomSchema),
  });
  const { register, handleSubmit, setError, formState } = form;
  const { save, formError } = useSave(
    setError,
    [
      'number',
      'type',
      'beds',
      'maxOccupancy',
      'price',
      // A duplicate number is reported on hotelId and number (the unique pair); the number field shows it.
      'hotelId',
    ],
    { priceMinor: 'price' },
  );
  const errors = formState.errors as Errors;
  // GEN-14: warn before a reload or Cancel drops the typed room.
  const dirty = formState.isDirty && !formState.isSubmitting;
  useUnsavedChanges(dirty);

  const onSubmit = handleSubmit(async (v) => {
    await save(
      () =>
        createRoom(hotelId, {
          number: v.number,
          type: v.type,
          ...toRoomNumbers(v, currency),
        }),
      `Room ${v.number} added. Now give it bookable dates.`,
      (room) => router.push(`${roomsHref}/${room.id}` as Route),
    );
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Room number or name"
          required
          hint="Unique in your hotel"
          error={errors.number?.message}
        >
          {(props) => <Input {...props} {...register('number')} />}
        </FormField>
        <FormField
          label="Type"
          required
          hint="e.g. Double, Family suite"
          error={errors.type?.message}
        >
          {(props) => <Input {...props} {...register('type')} />}
        </FormField>
      </div>
      <NumberFields register={register} errors={errors} currency={currency} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Spinner /> : null}
          Add room
        </Button>
        <DiscardChangesLink href={roomsHref} dirty={dirty} />
      </div>
    </form>
  );
}

/** HTL-05: change an active room's beds, guests and price. */
export function RoomDetailsForm({
  hotelId,
  roomId,
  currency,
  current,
}: {
  hotelId: string;
  roomId: string;
  currency: string;
  current: { beds: number; maxOccupancy: number; priceMinor: number };
}) {
  const form = useForm<RoomDetailsInput, unknown, RoomDetailsValues>({
    defaultValues: {
      beds: String(current.beds),
      maxOccupancy: String(current.maxOccupancy),
      price: toMajorText(current.priceMinor, currency),
    },
    resolver: zodResolver(roomDetailsSchema),
  });
  const { register, handleSubmit, setError, formState, reset, getValues } =
    form;
  const { save, formError } = useSave(
    setError,
    ['beds', 'maxOccupancy', 'price'],
    { priceMinor: 'price' },
  );
  useUnsavedChanges(formState.isDirty && !formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const ok = await save(
      () => updateRoom(hotelId, roomId, toRoomNumbers(values, currency)),
      'Room saved',
    );
    if (ok) reset(getValues());
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <NumberFields
        register={register as unknown as UseFormRegister<NewRoomInput>}
        errors={formState.errors as Errors}
        currency={currency}
      />
      <div>
        <Button
          type="submit"
          disabled={formState.isSubmitting || !formState.isDirty}
        >
          {formState.isSubmitting ? <Spinner /> : null}
          Save room
        </Button>
      </div>
    </form>
  );
}
