import { AllocateForm, RemoveIpo, SubscribeForm } from "@/components/forms/ipo-forms";
import { Badge, Card, CardTitle, EmptyState, LinkButton, M, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtMoney, fmtNum } from "@/lib/format";
import { loadPortfolio, perAccount } from "@/lib/portfolio/load";
import { isOwnBroker } from "@/lib/portfolio/savings";

export const dynamic = "force-dynamic";

export default async function IpoPage() {
  const user = await requireUser();
  const [p, subs] = await Promise.all([
    loadPortfolio(user.id),
    db.ipoSubscription.findMany({ where: { account: { userId: user.id } }, include: { asset: true, account: true }, orderBy: { date: "desc" } }),
  ]);
  const accounts = perAccount(p).filter((a) => !isOwnBroker(a.broker));
  const now = new Date();

  return (
    <>
      <PageHeader title="IPOs" subtitle="Subscribe, record how many shares you got, and follow them to listing." />
      {accounts.length === 0 ? (
        <EmptyState title="Add a broker first" body="IPO subscriptions are paid from a broker's cash." action={<LinkButton href="/accounts">Add broker</LinkButton>} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="h-fit">
            <CardTitle>New subscription</CardTitle>
            <SubscribeForm accounts={accounts.map((a) => ({ id: a.id, nickname: a.name, currency: a.currency, cash: a.cash }))} />
          </Card>
          <Card className="h-fit">
            <CardTitle>Your IPOs</CardTitle>
            {subs.length === 0 ? (
              <p className="text-sm text-muted">No subscriptions yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {subs.map((s) => {
                  const requested = Number(s.requestedQty);
                  const allocated = s.allocatedQty === null ? null : Number(s.allocatedQty);
                  const price = Number(s.offerPrice);
                  const status =
                    allocated === null ? "Waiting for allocation" : allocated === 0 ? "Not allocated" : s.listingDate && s.listingDate <= now ? "Listed" : "Waiting to list";
                  return (
                    <li key={s.id} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{s.asset.symbol}</p>
                          <p className="text-xs text-muted">
                            {s.account.nickname} · {fmtDate(s.date)}
                          </p>
                        </div>
                        <Badge className={status === "Listed" ? "bg-brand-soft text-brand-dark" : "bg-sky-50 text-sky-700"}>{status}</Badge>
                      </div>
                      <p className="mt-2 text-sm">
                        Asked for {fmtNum(requested)} at {fmtNum(price)} (<M>{fmtMoney(requested * price, s.account.currency)}</M>)
                        {allocated !== null && (
                          <>
                            {" "}
                            · got {fmtNum(allocated)} · <M>{fmtMoney((requested - allocated) * price, s.account.currency)}</M> returned to cash
                          </>
                        )}
                      </p>
                      {s.listingDate && <p className="text-xs text-muted">Listing {fmtDate(s.listingDate)}</p>}
                      {allocated === null && <AllocateForm id={s.id} requested={requested} listingDate={s.listingDate?.toISOString().slice(0, 10) ?? ""} />}
                      <div className="mt-1">
                        <RemoveIpo id={s.id} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        Until listing, IPO shares are valued at the offer price. After listing, add their market price under Prices. They’re tagged IPO; you can change the tag on Holdings.
      </p>
    </>
  );
}
