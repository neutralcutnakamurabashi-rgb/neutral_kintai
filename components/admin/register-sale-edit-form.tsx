"use client";

import { useActionState, useRef, useState } from "react";
import type { Choice } from "@/lib/admin/register-sales";
import type { getRegisterSaleForEdit } from "@/lib/admin/register-sale-edit";

type Model = Pick<NonNullable<Awaited<ReturnType<typeof getRegisterSaleForEdit>>>, "storeId" | "payment" | "customers" | "editable" | "fields">;
type BackfillOptions = {
  day: string;
  today: string;
  retail: (Choice & { price: number })[];
  menus: (Choice & { price: number })[];
  addonPrice: number;
};
const fieldClass = "min-h-10 rounded-md border border-input bg-background px-2 text-sm";
const buttonClass = "min-h-10 rounded-md border border-input bg-background px-3 text-sm";
const blankCustomer = { staffId: "", menuId: "", gender: "", age: "", extraCount: 0 };

function SelectField({ name, label, options, value, onChange }: {
  name: string;
  label: string;
  options: Choice[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <select name={name} className={fieldClass} value={value} required onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>選択してください</option>
        {options.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
  );
}

export function RegisterSaleEditForm({ action, model, fixedStore, revision, backfill, requestedReason }: {
  action: (previous: string | null, data: FormData) => Promise<string | null>;
  model: Model;
  fixedStore?: string;
  revision?: string;
  backfill?: BackfillOptions;
  requestedReason?: string;
}) {
  const [error, submit, pending] = useActionState(action, null);
  const [store, setStore] = useState(model.storeId);
  const [payment, setPayment] = useState(model.payment);
  const [reason, setReason] = useState(requestedReason ?? "");
  const [day, setDay] = useState(backfill?.day ?? "");
  const [time, setTime] = useState("");
  const [retail, setRetail] = useState<Record<string, number>>({});
  const [people, setPeople] = useState(model.customers.map((person, key) => ({ ...person, key })));
  const nextKey = useRef(people.length);
  const { fields } = model;
  const total = backfill ? people.reduce((sum, person) => sum
    + (backfill.menus.find(({ id }) => id === person.menuId)?.price ?? 0)
    + person.extraCount * backfill.addonPrice, 0)
    + backfill.retail.reduce((sum, item) => sum + (retail[item.id] ?? 0) * item.price, 0) : 0;

  function update(key: number, values: Partial<Model["customers"][number]>) {
    setPeople((current) => current.map((person) => person.key === key ? { ...person, ...values } : person));
  }

  return (
    <form action={submit} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      {revision && <input name="revision" type="hidden" value={revision} />}
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        {backfill && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">実際の会計日
              <input name="day" type="date" max={backfill.today} required className={fieldClass}
                value={day} onChange={(event) => setDay(event.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">会計時刻（分かる場合）
              <input name="time" type="time" className={fieldClass} value={time} onChange={(event) => setTime(event.target.value)} />
            </label>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {fixedStore ? (
            <div className="grid gap-1 text-sm">
              <span>店舗</span><p className={fieldClass + " flex items-center"}>{fixedStore}</p>
              <input name="storeId" type="hidden" value={model.storeId} />
            </div>
          ) : <SelectField name="storeId" label="店舗" options={fields.stores} value={store} onChange={setStore} />}
          <SelectField name="payment" label="決済方法" options={fields.payments} value={payment} onChange={setPayment} />
        </div>
        {model.editable ? (
          <>
            {people.map((person, index) => (
              <fieldset key={person.key} className="min-w-0 rounded-lg border border-input p-3">
                <legend className="px-1 text-sm font-medium">お客様 {index + 1}人目</legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <SelectField name="staffId" label="担当者" options={fields.staff} value={person.staffId} onChange={(staffId) => update(person.key, { staffId })} />
                  <SelectField name="menuId" label="メニュー" options={fields.menus} value={person.menuId} onChange={(menuId) => update(person.key, { menuId })} />
                  <label className="grid gap-1 text-sm">追加メニューの数
                    <input name="extraCount" className={fieldClass} type="number" min="0" step="1" required value={person.extraCount} onChange={(event) => update(person.key, { extraCount: event.target.valueAsNumber || 0 })} />
                  </label>
                  <SelectField name="age" label="年代" options={fields.ages} value={person.age} onChange={(age) => update(person.key, { age })} />
                  <SelectField name="gender" label="性別" options={fields.genders} value={person.gender} onChange={(gender) => update(person.key, { gender })} />
                </div>
                {(backfill || people.length > 1) && <button className={buttonClass + " mt-3"} type="button" onClick={() => setPeople((current) => current.filter(({ key }) => key !== person.key))}>このお客様の入力を削除</button>}
              </fieldset>
            ))}
            <button
              className={buttonClass}
              type="button"
              onClick={() => {
                const key = nextKey.current++;
                const demographics = backfill ? { age: "不明", gender: "不明" } : {};
                setPeople((current) => [...current, { key, ...blankCustomer, ...demographics }]);
              }}
            >
              お客様を追加
            </button>
          </>
        ) : <p className="text-sm text-muted-foreground">この会計は旧形式で保存されているため、店舗と決済方法を修正できます。</p>}
        {backfill && (
          <fieldset className="min-w-0 rounded-lg border border-input p-3">
            <legend className="px-1 text-sm font-medium">店販（ある場合）</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {backfill.retail.map((item) => (
                <label key={item.id} className="grid gap-1 text-sm">{item.label}（¥{item.price.toLocaleString("ja-JP")}）
                  <input name={item.id} className={fieldClass} type="number" min="0" step="1"
                    value={retail[item.id] ?? 0} onChange={(event) => {
                      const quantity = event.target.valueAsNumber || 0;
                      setRetail((current) => ({ ...current, [item.id]: quantity }));
                    }} />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="grid gap-1 text-sm">{backfill ? "追加理由" : "修正理由"}
          {requestedReason && <span className="text-muted-foreground">依頼時の理由を入力済みです。必要に応じて追記できます。</span>}
          <textarea name="reason" className={fieldClass + " p-2"} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={2} />
        </label>
        {backfill ? <p className="text-sm font-medium">会計合計 ¥{total.toLocaleString("ja-JP")}</p>
          : <p className="text-sm text-muted-foreground">明細に応じて金額を再計算し、修正履歴を記録します。</p>}
        <button type="submit" className="min-h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          {pending ? "保存中…" : backfill ? "会計を追加" : "修正を保存"}
        </button>
      </fieldset>
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
    </form>
  );
}
