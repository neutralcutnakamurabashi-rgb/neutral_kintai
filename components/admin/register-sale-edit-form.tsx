"use client";

import { useActionState, useRef, useState } from "react";
import type { Choice } from "@/lib/admin/register-sales";
import type { getRegisterSaleForEdit } from "@/lib/admin/register-sale-edit";

type Model = Omit<NonNullable<Awaited<ReturnType<typeof getRegisterSaleForEdit>>>, "registeredAt">;
const fieldClass = "min-h-10 rounded-md border border-input bg-background px-2 text-sm";
const buttonClass = "min-h-10 rounded-md border border-input bg-background px-3 text-sm";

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

export function RegisterSaleEditForm({ action, model, fixedStore }: {
  action: (previous: string | null, data: FormData) => Promise<string | null>;
  model: Model;
  fixedStore?: string;
}) {
  const [error, submit, pending] = useActionState(action, null);
  const [store, setStore] = useState(model.storeId);
  const [payment, setPayment] = useState(model.payment);
  const [reason, setReason] = useState("");
  const [people, setPeople] = useState(model.customers.map((person, key) => ({ ...person, key })));
  const nextKey = useRef(people.length);
  const { fields } = model;

  function update(key: number, values: Partial<Model["customers"][number]>) {
    setPeople((current) => current.map((person) => person.key === key ? { ...person, ...values } : person));
  }

  return (
    <form action={submit} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <input name="revision" type="hidden" value={model.revision} />
      <fieldset disabled={pending} className="min-w-0 space-y-4">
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
                {people.length > 1 && <button className={buttonClass + " mt-3"} type="button" onClick={() => setPeople((current) => current.filter(({ key }) => key !== person.key))}>このお客様の入力を削除</button>}
              </fieldset>
            ))}
            <button
              className={buttonClass}
              type="button"
              onClick={() => {
                const key = nextKey.current++;
                setPeople((current) => [...current, { key, staffId: "", menuId: "", gender: "", age: "", extraCount: 0 }]);
              }}
            >
              お客様を追加
            </button>
          </>
        ) : <p className="text-sm text-muted-foreground">この会計は旧形式で保存されているため、店舗と決済方法を修正できます。</p>}
        <label className="grid gap-1 text-sm">修正理由
          <textarea name="reason" className={fieldClass + " p-2"} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={2} />
        </label>
        <p className="text-sm text-muted-foreground">明細に応じて金額を再計算し、修正履歴を記録します。</p>
        <button type="submit" className="min-h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          {pending ? "保存中…" : "修正を保存"}
        </button>
      </fieldset>
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
    </form>
  );
}
