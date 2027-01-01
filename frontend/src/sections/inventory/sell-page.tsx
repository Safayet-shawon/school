'use client';

import { ArrowDown, Minus, PackageSearch, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { toProblem } from '@/api/problem';
import { storeService as service } from '@/api/services/inventory';
import type { CatalogItem, PaymentMethod, Sale, StoreCatalog, StoreStudent } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input, SearchInput } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { Alert, StateMessage } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import {
  billOf,
  itemByCode,
  quantityOf,
  searchCatalog,
  withQuantity,
  type CartLine,
  type Terms,
} from './cart';
import { LoadingCard } from './parts';
import { useCatalog, useInventoryKeys, useSale } from './queries';
import { SaleResult } from './sale-parts';
import { StudentPicker } from './student-picker';

const methods = ['cash', 'bkash', 'nagad', 'bank'] as const;

/** The counter of the shop. Each customer starts with an empty counter of their own. */
export function SellPage() {
  const t = useTranslations('Inventory.sell');
  const [locationId, setLocationId] = useState<string>();
  const [round, setRound] = useState(0);
  const query = useCatalog(locationId ? { locationId } : {});
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('about')} />
      </div>
      <QueryView query={query} loading={<LoadingCard rows={8} />}>
        {(catalog) =>
          catalog.locationId ? (
            <Counter
              key={`${catalog.locationId}-${round}`}
              catalog={catalog}
              locationId={catalog.locationId}
              onLocation={setLocationId}
              onStale={() => void query.refetch()}
              onNext={() => setRound((now) => now + 1)}
            />
          ) : (
            <Card>
              <StateMessage
                icon={PackageSearch}
                title={t('noShop')}
                description={t('noShopBody')}
              />
            </Card>
          )
        }
      </QueryView>
    </>
  );
}

interface CounterProps {
  catalog: StoreCatalog;
  locationId: string;
  onLocation: (locationId: string) => void;
  onStale: () => void;
  onNext: () => void;
}

function Counter({ catalog, locationId, onLocation, onStale, onNext }: CounterProps) {
  const t = useTranslations('Inventory.sell');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const money = useMoney();
  const named = useNamed();
  const refusal = useRefusal('Inventory.errors');
  const keys = useInventoryKeys();
  const keyFor = useSubmissionKey();
  const search = useRef<HTMLInputElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [student, setStudent] = useState<StoreStudent | null>(null);
  const [customer, setCustomer] = useState('');
  const [terms, setTerms] = useState<Terms>({
    discount: '',
    reason: '',
    method: 'cash',
    received: '',
  });
  const [said, setSaid] = useState('');
  const [checked, setChecked] = useState(false);
  const [review, setReview] = useState(false);
  const [saleId, setSaleId] = useState<string | null>(null);
  const bill = billOf(cart, catalog.items, terms, catalog.mayAuthorize);

  const sell = useChange(
    () => {
      const facts = {
        locationId,
        studentId: student?.id ?? null,
        customerName: student ? '' : customer.trim(),
        lines: bill.lines.map(({ item, quantity }) => ({
          itemId: item.id,
          quantity,
          unitPriceMinor: item.priceMinor,
        })),
        discountMinor: bill.discountMinor,
        discountReason: bill.discountMinor > 0 ? terms.reason.trim() : '',
        method: terms.method,
        receivedMinor: bill.receivedMinor,
      };
      return service.sell({ ...facts, submissionKey: keyFor(facts) });
    },
    (sale: Sale) => keys.one('sales', sale.id),
  );

  const change = (item: CatalogItem, wanted: number) => {
    const next = withQuantity(cart, item, wanted);
    const now = quantityOf(next, item.id);
    setCart(next);
    setSaid(
      wanted > item.available
        ? t('onlyLeft', { count: item.available, name: localized(item.name) })
        : now === 0
          ? t('removed', { name: localized(item.name) })
          : t('inCart', { count: now, name: localized(item.name) }),
    );
  };
  const ready =
    bill.lines.length > 0 && bill.short.length === 0 && Object.keys(bill.problems).length === 0;
  const toReview = () => {
    setChecked(true);
    if (!ready) {
      // The first field that is wrong gets the cursor, once its message is there.
      if (bill.lines.length > 0) {
        requestAnimationFrame(() =>
          counter.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(),
        );
      }
      return;
    }
    sell.reset();
    setReview(true);
  };
  const confirm = () => {
    if (sell.isPending) return;
    sell.mutate(undefined, {
      onSuccess: (sale) => {
        setReview(false);
        setSaleId(sale.id);
      },
      onError: (error) => {
        // The price or the stock changed under this cart, so the newest ones have to be seen.
        if (Object.keys(toProblem(error).fields).some((field) => field.startsWith('lines'))) {
          onStale();
        }
      },
    });
  };

  // The keys work from anywhere on the page, because a cashier keeps the hands on the keyboard.
  const actions = useRef({ toReview, confirm, review, done: false });
  useEffect(() => {
    actions.current = { toReview, confirm, review, done: saleId !== null };
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== 'F2' && event.key !== 'F9')) return;
      const now = actions.current;
      if (now.done) return;
      event.preventDefault();
      if (event.key === 'F2') {
        if (!now.review) search.current?.focus();
      } else if (now.review) now.confirm();
      else now.toReview();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  if (saleId) return <Finished saleId={saleId} onNext={onNext} />;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div>
        <Card>
          {catalog.locations.length > 1 ? (
            <div className="px-4 pt-4 md:px-6">
              <Field label={t('shop')}>
                <Select
                  options={named(catalog.locations)}
                  value={locationId}
                  onValueChange={onLocation}
                />
              </Field>
            </div>
          ) : null}
          <Shelf
            items={catalog.items}
            cart={cart}
            search={search}
            onAdd={change}
            onSaid={setSaid}
          />
          <p
            role="status"
            className={cn(
              'min-h-10 border-t border-line px-4 py-2 text-label md:px-6',
              // Without a keyboard the keys are of no use.
              !said && 'pointer-coarse:sr-only',
            )}
          >
            {said || t('keys')}
          </p>
        </Card>
        {bill.lines.length > 0 ? (
          <CartBar
            count={bill.lines.length}
            total={money(bill.totalMinor)}
            onOpen={() => {
              counter.current?.focus({ preventScroll: true });
              counter.current?.scrollIntoView({ block: 'start' });
            }}
          />
        ) : null}
      </div>
      <div
        ref={counter}
        role="group"
        tabIndex={-1}
        aria-label={t('cartAndPayment')}
        className="grid scroll-mt-20 gap-4 outline-none"
      >
        <Card>
          <CardHeader
            title={t('cart')}
            description={t('cartCount', { count: bill.lines.length })}
          />
          {bill.lines.length === 0 ? (
            <StateMessage
              icon={ShoppingCart}
              title={t('empty')}
              description={t('emptyBody')}
              className="py-6"
            />
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {bill.lines.map(({ item, quantity }) => (
                <CartRow
                  key={item.id}
                  item={item}
                  quantity={quantity}
                  onChange={(wanted) => change(item, wanted)}
                />
              ))}
            </ul>
          )}
        </Card>
        <Card className="grid gap-4 px-4 py-4 md:px-6">
          <StudentPicker
            student={student}
            onStudent={setStudent}
            customer={customer}
            onCustomer={setCustomer}
          />
          <Payment
            terms={terms}
            problems={checked ? bill.problems : {}}
            onChange={(part) => setTerms((now) => ({ ...now, ...part }))}
            limit={catalog.mayAuthorize ? null : catalog.discountLimitPercent}
            exact={plainTaka(Math.max(0, bill.totalMinor))}
          />
          <dl className="grid gap-1 border-t border-line pt-3">
            {bill.discountMinor > 0 ? (
              <>
                <Sum label={t('gross')} value={money(bill.grossMinor)} />
                <Sum label={t('discount')} value={money(-bill.discountMinor)} />
              </>
            ) : null}
            <Sum label={t('total')} value={money(bill.totalMinor)} strong />
            {bill.changeMinor === null || bill.problems.received ? null : (
              <Sum label={t('change')} value={money(bill.changeMinor)} />
            )}
          </dl>
          {checked && bill.lines.length === 0 ? (
            <Alert live tone="warning" title={t('nothing')} />
          ) : null}
          {bill.short.length > 0 ? (
            <Alert
              live
              tone="danger"
              title={t('short', {
                names: bill.short.map(({ item }) => localized(item.name)).join(', '),
              })}
            />
          ) : null}
          <Button size="lg" className="w-full" onClick={toReview}>
            {t('review')} <span className="text-label font-normal pointer-coarse:hidden">F9</span>
          </Button>
        </Card>
      </div>
      <ConfirmDialog
        open={review}
        onOpenChange={setReview}
        title={t('reviewTitle', { amount: money(bill.totalMinor) })}
        description={t(terms.method === 'cash' ? 'reviewCash' : 'reviewOther')}
        confirmLabel={t(terms.method === 'cash' ? 'confirmCash' : 'confirmOther')}
        cancelLabel={common('cancel')}
        loading={sell.isPending}
        onConfirm={confirm}
      >
        <Review
          bill={bill}
          who={student ? localized(student.name) : customer.trim()}
          method={terms.method}
        />
        {sell.error ? (
          <Alert live tone="danger" title={refusal(sell.error)} className="mt-3" />
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

/**
 * Where the cart stands below the goods, this stays at the foot of the screen while somebody
 * chooses, so the sum is always in sight and the payment one press away.
 */
function CartBar({ count, total, onOpen }: { count: number; total: string; onOpen: () => void }) {
  const t = useTranslations('Inventory.sell');
  return (
    <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 pt-3 md:bottom-4 lg:hidden">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 w-full items-center gap-3 rounded-control bg-primary px-4 py-2 text-left text-white transition-colors hover:bg-primary-hover"
      >
        <ShoppingCart className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-label">{t('cartCount', { count })}</span>
          <span className="block text-lead font-semibold tabular-nums">{total}</span>
        </span>
        <span className="flex items-center gap-1.5 text-right font-semibold">
          {t('toCart')}
          <ArrowDown className="size-4.5 shrink-0" aria-hidden />
        </span>
      </button>
    </div>
  );
}

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', strong && 'text-heading font-semibold')}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

interface ShelfProps {
  items: readonly CatalogItem[];
  cart: readonly CartLine[];
  search: React.RefObject<HTMLInputElement | null>;
  onAdd: (item: CatalogItem, wanted: number) => void;
  onSaid: (text: string) => void;
}

/** Search, scan or tap. A scanner types the code and presses Enter, exactly like a person. */
function Shelf({ items, cart, search, onAdd, onSaid }: ShelfProps) {
  const t = useTranslations('Inventory.sell');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const id = useId();
  const [typed, setTyped] = useState('');
  const [marked, setMarked] = useState(0);
  const found = searchCatalog(items, typed);
  const at = Math.min(marked, found.length - 1);
  const add = (item: CatalogItem) => onAdd(item, quantityOf(cart, item.id) + 1);
  useEffect(() => {
    // On a phone this would open the keyboard over the goods that can simply be tapped.
    if (!window.matchMedia('(pointer: coarse) and (width < 48rem)').matches) {
      search.current?.focus();
    }
  }, [search]);
  return (
    <>
      <div className="px-4 py-4 md:px-6">
        <SearchInput
          ref={search}
          value={typed}
          onValueChange={(value) => {
            setTyped(value);
            setMarked(0);
          }}
          label={t('search')}
          placeholder={t('searchHint')}
          clearLabel={admin('clearSearch')}
          autoComplete="off"
          aria-describedby={`${id}-help`}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              const next = Math.max(0, Math.min(found.length - 1, at + step));
              setMarked(next);
              document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
              if (found[next]) onSaid(localized(found[next].name));
            } else if (event.key === 'Enter' && typed.trim()) {
              event.preventDefault();
              const item = itemByCode(items, typed) ?? found[at];
              if (!item) return onSaid(t('unknownCode', { code: typed.trim() }));
              add(item);
              setTyped('');
              setMarked(0);
            }
          }}
        />
        <p id={`${id}-help`} className="mt-1.5 text-caption text-ink-muted pointer-coarse:sr-only">
          {t('searchHelp')}
        </p>
      </div>
      {found.length === 0 ? (
        <StateMessage icon={PackageSearch} title={t('nothingFound')} className="py-6" />
      ) : (
        <ul
          aria-label={t('goods')}
          className="grid max-h-[28rem] gap-2 overflow-y-auto px-4 pb-4 min-[22.5rem]:grid-cols-2 md:px-6 xl:grid-cols-3"
        >
          {found.map((item, index) => {
            const taken = quantityOf(cart, item.id);
            const left = item.available - taken;
            return (
              <li key={item.id} id={`${id}-${index}`}>
                <button
                  type="button"
                  disabled={left <= 0}
                  onClick={() => add(item)}
                  className={cn(
                    'flex h-full w-full flex-col rounded-control border border-line p-3 text-left transition-colors hover:border-primary-line hover:bg-primary-soft disabled:bg-sunken disabled:hover:border-line',
                    taken > 0 && 'border-primary-line',
                    typed.trim() && index === at && 'border-primary bg-primary-soft',
                  )}
                >
                  <span className="font-semibold">{localized(item.name)}</span>
                  <span className="text-caption text-ink-secondary">{item.sku}</span>
                  <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 pt-2">
                    <span className="font-semibold tabular-nums">{money(item.priceMinor)}</span>
                    <span className="text-label text-ink-secondary">
                      {left > 0 ? t('left', { count: format.number(left) }) : t('soldOut')}
                    </span>
                  </span>
                  {taken > 0 ? (
                    <span className="mt-1.5 flex items-center gap-1.5 text-label font-semibold text-primary">
                      <ShoppingCart className="size-4 shrink-0" aria-hidden />
                      {t('taken', { count: taken })}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function CartRow({
  item,
  quantity,
  onChange,
}: {
  item: CatalogItem;
  quantity: number;
  onChange: (wanted: number) => void;
}) {
  const t = useTranslations('Inventory.sell');
  const localized = useLocalized();
  const money = useMoney();
  const name = localized(item.name);
  // While somebody types, the box may be empty. The cart follows when a number stands there.
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <li className="grid gap-2 px-4 py-3 md:px-6">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block font-semibold">{name}</span>
          <span className="block text-label text-ink-secondary">
            {t('each', { amount: money(item.priceMinor) })}
          </span>
        </span>
        <span className="font-semibold tabular-nums">{money(item.priceMinor * quantity)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <IconButton
          variant="secondary"
          label={t('less', { name })}
          onClick={() => onChange(quantity - 1)}
        >
          <Minus aria-hidden />
        </IconButton>
        <Input
          aria-label={t('quantityOf', { name })}
          inputMode="numeric"
          className="w-16 text-center"
          value={typing ?? String(quantity)}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const text = event.target.value.replace(/\D/g, '');
            setTyping(text);
            if (Number(text) > 0) onChange(Number(text));
          }}
          onBlur={() => setTyping(null)}
        />
        <IconButton
          variant="secondary"
          label={t('more', { name })}
          disabled={quantity >= item.available}
          onClick={() => onChange(quantity + 1)}
        >
          <Plus aria-hidden />
        </IconButton>
        <IconButton className="ml-auto" label={t('remove', { name })} onClick={() => onChange(0)}>
          <Trash2 aria-hidden />
        </IconButton>
      </div>
    </li>
  );
}

function Payment({
  terms,
  problems,
  onChange,
  limit,
  exact,
}: {
  terms: Terms;
  problems: ReturnType<typeof billOf>['problems'];
  onChange: (part: Partial<Terms>) => void;
  /** The most this person may take off alone, in percent. */
  limit: number | null;
  exact: string;
}) {
  const t = useTranslations('Inventory.sell');
  const ways = useTranslations('Finance.method');
  const words = useErrorText('Inventory.errors');
  const format = useFormat();
  return (
    <>
      <div className="grid gap-3">
        <Field
          label={t('discountField')}
          hint={limit === null ? undefined : t('discountHint', { percent: format.number(limit) })}
          error={words(problems.discount)}
        >
          <Input
            inputMode="decimal"
            value={terms.discount}
            onChange={(event) => onChange({ discount: event.target.value })}
          />
        </Field>
        {terms.discount.trim() ? (
          <Field label={t('discountReason')} required error={words(problems.reason)}>
            <Input
              value={terms.reason}
              maxLength={200}
              onChange={(event) => onChange({ reason: event.target.value })}
            />
          </Field>
        ) : null}
      </div>
      <fieldset>
        <legend className="mb-1.5 text-label font-semibold">{t('method')}</legend>
        <RadioCards
          className="grid-cols-2"
          value={terms.method}
          onValueChange={(method) => onChange({ method: method as PaymentMethod })}
          options={methods.map((value) => ({ value, label: ways(value) }))}
        />
      </fieldset>
      {terms.method === 'cash' ? (
        <div className="flex items-start gap-2">
          <Field className="flex-1" label={t('received')} required error={words(problems.received)}>
            <Input
              inputMode="decimal"
              value={terms.received}
              onChange={(event) => onChange({ received: event.target.value })}
            />
          </Field>
          <Button
            variant="secondary"
            className="mt-7"
            onClick={() => onChange({ received: exact })}
          >
            {t('exact')}
          </Button>
        </div>
      ) : (
        <p className="text-label text-ink-secondary">{t('otherHint')}</p>
      )}
    </>
  );
}

function Review({
  bill,
  who,
  method,
}: {
  bill: ReturnType<typeof billOf>;
  who: string;
  method: PaymentMethod;
}) {
  const t = useTranslations('Inventory.sell');
  const ways = useTranslations('Finance.method');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  return (
    <div className="grid gap-3">
      <p className="text-label text-ink-secondary">
        {who || t('walkIn')} · {ways(method)}
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {bill.lines.map(({ item, quantity }) => (
          <li key={item.id} className="flex justify-between gap-3 py-2">
            <span>
              {format.number(quantity)} × {localized(item.name)}
            </span>
            <span className="tabular-nums">{money(item.priceMinor * quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="grid gap-1">
        {bill.discountMinor > 0 ? (
          <Sum label={t('discount')} value={money(-bill.discountMinor)} />
        ) : null}
        <Sum label={t('total')} value={money(bill.totalMinor)} strong />
        {bill.receivedMinor !== null && bill.changeMinor !== null ? (
          <>
            <Sum label={t('receivedShort')} value={money(bill.receivedMinor)} />
            <Sum label={t('change')} value={money(bill.changeMinor)} />
          </>
        ) : null}
      </dl>
    </div>
  );
}

/** The sale as the API knows it now. A payment that is not confirmed has no receipt. */
function Finished({ saleId, onNext }: { saleId: string; onNext: () => void }) {
  const query = useSale(saleId);
  return (
    <QueryView query={query} loading={<LoadingCard />}>
      {(sale) => <SaleResult sale={sale} onNext={onNext} />}
    </QueryView>
  );
}
