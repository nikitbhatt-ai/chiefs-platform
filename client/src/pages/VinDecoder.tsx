import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Search, Car, Fuel, Gauge, Settings2, MapPin, ShieldCheck, Loader2, AlertCircle, Copy, Check, History, Wrench, PlusCircle, X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface VinData {
  make: string;
  model: string;
  year: string;
  trim: string;
  bodyClass: string;
  driveType: string;
  fuelType: string;
  engineCylinders: string;
  engineDisplacement: string;
  transmissionStyle: string;
  doors: string;
  gvwr: string;
  plantCountry: string;
  plantCity: string;
  vehicleType: string;
  errorCode: string;
  errorText: string;
}

export default function VinDecoder() {
  const [vin, setVin] = useState("");
  const [copied, setCopied] = useState(false);
  const [decodedVin, setDecodedVin] = useState("");
  const [showAddLot, setShowAddLot] = useState(false);
  const [lotForm, setLotForm] = useState({
    zone: "dealership" as string,
    status: "intake" as string,
    purchasePrice: "",
    listPrice: "",
    stockNumber: "",
    color: "",
    mileage: "",
  });
  const { toast } = useToast();

  const decodeMutation = useMutation({
    mutationFn: (vinStr: string) =>
      apiRequest("GET", `/api/vin/decode/${vinStr}`).then(r => r.json()) as Promise<VinData>,
    onError: (err: any) => {
      toast({ title: "Decode failed", description: err.message || "Check VIN and try again", variant: "destructive" });
    },
  });

  const data = decodeMutation.data;
  const hasError = data && data.errorCode !== "0" && data.errorCode !== "0 - VIN decoded clean. Check Digit (9th position) is correct";

  function handleDecode() {
    const cleaned = vin.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (cleaned.length !== 17) {
      toast({ title: "Invalid VIN", description: "VIN must be exactly 17 characters", variant: "destructive" });
      return;
    }
    setVin(cleaned);
    setDecodedVin(cleaned);
    decodeMutation.mutate(cleaned);
  }

  const addToLotMutation = useMutation({
    mutationFn: (vehicleData: any) => apiRequest("POST", "/api/vehicles", vehicleData).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] });
      toast({ title: "Vehicle added to lot", description: "Vehicle added to lot successfully" });
      setShowAddLot(false);
      setLotForm({ zone: "dealership", status: "intake", purchasePrice: "", listPrice: "", stockNumber: "", color: "", mileage: "" });
    },
    onError: (err: any) => toast({ title: "Failed to add vehicle", description: err.message, variant: "destructive" }),
  });

  function handleAddToLot() {
    if (!data) return;
    addToLotMutation.mutate({
      vin: decodedVin,
      year: data.year || "",
      make: data.make || "",
      model: data.model || "",
      trim: data.trim || "",
      color: lotForm.color || null,
      mileage: lotForm.mileage ? Number(lotForm.mileage) : 0,
      stockNumber: lotForm.stockNumber || null,
      zone: lotForm.zone,
      status: lotForm.status,
      purchasePrice: lotForm.purchasePrice ? Number(lotForm.purchasePrice) : 0,
      listPrice: lotForm.listPrice ? Number(lotForm.listPrice) : 0,
    });
  }

  const { data: vinHistory = [], isLoading: historyLoading } = useQuery<any[]>({
    queryKey: ["/api/vin", decodedVin, "history"],
    queryFn: () => apiRequest("GET", `/api/vin/${decodedVin}/history`).then(r => r.json()),
    enabled: !!decodedVin && decodeMutation.isSuccess,
  });

  function copyToClipboard(text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const infoSections = data ? [
    {
      title: "Vehicle",
      icon: Car,
      fields: [
        { label: "Year", value: data.year },
        { label: "Make", value: data.make },
        { label: "Model", value: data.model },
        { label: "Trim", value: data.trim },
        { label: "Body Style", value: data.bodyClass },
        { label: "Vehicle Type", value: data.vehicleType },
        { label: "Doors", value: data.doors },
      ],
    },
    {
      title: "Powertrain",
      icon: Gauge,
      fields: [
        { label: "Engine", value: [data.engineDisplacement, data.engineCylinders ? `${data.engineCylinders} cyl` : ""].filter(Boolean).join(" / ") },
        { label: "Fuel Type", value: data.fuelType },
        { label: "Transmission", value: data.transmissionStyle },
        { label: "Drive Type", value: data.driveType },
      ],
    },
    {
      title: "Specifications",
      icon: Settings2,
      fields: [
        { label: "GVWR", value: data.gvwr },
      ],
    },
    {
      title: "Manufacturing",
      icon: MapPin,
      fields: [
        { label: "Plant Country", value: data.plantCountry },
        { label: "Plant City", value: data.plantCity },
      ],
    },
  ] : [];

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-display font-bold text-white">VIN Decoder</h1>
        <p className="text-xs text-zinc-500 font-body mt-0.5">Decode any 17-digit VIN using NHTSA vehicle data</p>
      </div>

      {/* Search Bar */}
      <div className="bg-[#161624] border border-white/5 rounded-lg p-5">
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="text-xs text-zinc-400 font-body font-semibold block mb-1.5">Vehicle Identification Number</label>
            <div className="relative">
              <Car size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input
                value={vin}
                onChange={e => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}
                placeholder="Enter 17-character VIN (e.g. 1FTFW1E80MFA12345)"
                className="pl-9 bg-white/5 border-white/10 text-white font-mono text-sm tracking-widest h-10"
                onKeyDown={e => { if (e.key === "Enter") handleDecode(); }}
                data-testid="input-vin"
              />
              <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-body font-semibold ${vin.length === 17 ? "text-emerald-400" : "text-zinc-600"}`}>
                {vin.length}/17
              </span>
            </div>
          </div>
          <Button
            onClick={handleDecode}
            disabled={decodeMutation.isPending || vin.length !== 17}
            className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold h-10 px-5"
            data-testid="button-decode-vin"
          >
            {decodeMutation.isPending ? (
              <><Loader2 size={14} className="mr-1.5 animate-spin" /> Decoding...</>
            ) : (
              <><Search size={14} className="mr-1.5" /> Decode VIN</>
            )}
          </Button>
        </div>

        {/* VIN format hint */}
        <div className="flex items-center gap-4 mt-3 text-[10px] text-zinc-600 font-body">
          <span>Positions 1-3: Manufacturer</span>
          <span>4-8: Vehicle attributes</span>
          <span>9: Check digit</span>
          <span>10: Model year</span>
          <span>11: Plant</span>
          <span>12-17: Sequence</span>
        </div>
      </div>

      {/* Error State */}
      {decodeMutation.isError && (
        <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-4 flex items-center gap-3">
          <AlertCircle size={16} className="text-red-400 flex-shrink-0" />
          <div>
            <div className="text-sm text-red-400 font-body font-semibold">Decode Failed</div>
            <div className="text-xs text-red-400/70 font-body mt-0.5">
              {(decodeMutation.error as any)?.message || "Unable to decode VIN. Check the number and try again."}
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {data && !decodeMutation.isPending && (
        <div className="space-y-4">
          {/* Title card */}
          <div className="bg-[#161624] border border-white/5 rounded-lg p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <ShieldCheck size={14} className="text-emerald-400" />
                  <span className="text-[10px] text-emerald-400 font-body font-semibold uppercase tracking-wider">Decoded Successfully</span>
                </div>
                <h2 className="text-lg font-display font-bold text-white">
                  {data.year} {data.make} {data.model} {data.trim}
                </h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs font-mono text-zinc-400 tracking-wider">{vin}</span>
                  <button
                    onClick={() => copyToClipboard(vin)}
                    className="p-0.5 text-zinc-600 hover:text-amber-400 transition-colors"
                    data-testid="button-copy-vin"
                  >
                    {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  </button>
                </div>
              </div>
              <div className="flex gap-2 items-center">
                {data.bodyClass && (
                  <span className="badge-status bg-amber-500/15 text-amber-400">{data.bodyClass}</span>
                )}
                {data.vehicleType && (
                  <span className="badge-status bg-blue-500/15 text-blue-400">{data.vehicleType}</span>
                )}
                <Button
                  size="sm"
                  className="bg-emerald-600 text-white hover:bg-emerald-500 font-body text-xs h-7 ml-2"
                  onClick={() => setShowAddLot(true)}
                  data-testid="button-add-to-lot"
                >
                  <PlusCircle size={12} className="mr-1" /> Add to Vehicle Lot
                </Button>
              </div>
            </div>
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-2 gap-4">
            {infoSections.map(section => {
              const SectionIcon = section.icon;
              const filledFields = section.fields.filter(f => f.value);
              if (filledFields.length === 0) return null;
              return (
                <div key={section.title} className="bg-[#161624] border border-white/5 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <SectionIcon size={14} className="text-amber-400" />
                    <span className="text-xs text-zinc-400 font-body font-semibold uppercase tracking-wider">{section.title}</span>
                  </div>
                  <div className="space-y-2">
                    {filledFields.map(field => (
                      <div key={field.label} className="flex items-baseline justify-between">
                        <span className="text-xs text-zinc-500 font-body">{field.label}</span>
                        <span className="text-sm text-white font-body font-medium text-right">{field.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* NHTSA notice */}
          {data.errorText && (
            <div className="text-[10px] text-zinc-600 font-body px-1">
              NHTSA Note: {data.errorText.slice(0, 200)}
            </div>
          )}

          {/* Work Order History */}
          <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <History size={14} className="text-amber-400" />
              <span className="text-xs text-zinc-400 font-body font-semibold uppercase tracking-wider">Work Order History</span>
            </div>
            {historyLoading ? (
              <div className="text-xs text-zinc-600 font-body py-2">Loading history...</div>
            ) : vinHistory.length === 0 ? (
              <div className="text-xs text-zinc-600 font-body py-2" data-testid="text-no-vin-history">No work order history for this VIN</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/8">
                      <th className="text-left px-2 py-1.5 text-zinc-500 font-body">WO Number</th>
                      <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Stage</th>
                      <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Customer</th>
                      <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Vehicle</th>
                      <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Completed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vinHistory.map((entry: any, i: number) => (
                      <tr key={i} className="border-b border-white/5 hover:bg-white/3" data-testid={`vin-history-row-${i}`}>
                        <td className="px-2 py-2 font-mono text-amber-400 font-body">{entry.workOrder?.woNumber || "—"}</td>
                        <td className="px-2 py-2 text-zinc-300 font-body capitalize">{entry.workOrder?.stage?.replace(/_/g, " ") || "—"}</td>
                        <td className="px-2 py-2 text-zinc-300 font-body">{entry.customer?.name || "—"}</td>
                        <td className="px-2 py-2 text-zinc-500 font-body">{entry.deal ? [entry.deal.vehicleYear, entry.deal.vehicleMake, entry.deal.vehicleModel].filter(Boolean).join(" ") : "—"}</td>
                        <td className="px-2 py-2 text-zinc-500 font-body">{entry.workOrder?.completedAt ? new Date(entry.workOrder.completedAt).toLocaleDateString() : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add to Lot Dialog */}
      {showAddLot && data && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" data-testid="add-to-lot-dialog">
          <div className="bg-[#161624] border border-white/10 rounded-xl p-6 w-[440px] max-w-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-bold font-display text-white">Add to Vehicle Lot</h3>
                <p className="text-xs text-zinc-500 font-body mt-0.5">{data.year} {data.make} {data.model}</p>
              </div>
              <button onClick={() => setShowAddLot(false)} className="text-zinc-500 hover:text-white" data-testid="button-close-add-lot">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">Zone</label>
                  <select
                    className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3"
                    value={lotForm.zone}
                    onChange={e => setLotForm(f => ({ ...f, zone: e.target.value }))}
                    data-testid="select-lot-zone"
                  >
                    <option value="dealership">Dealership</option>
                    <option value="upfitting">Upfitting</option>
                    <option value="govdeals">GovDeals</option>
                    <option value="sames">SAMES</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">Status</label>
                  <select
                    className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3"
                    value={lotForm.status}
                    onChange={e => setLotForm(f => ({ ...f, status: e.target.value }))}
                    data-testid="select-lot-status"
                  >
                    <option value="intake">Intake</option>
                    <option value="available">Available</option>
                    <option value="in_upfitting">In Upfitting</option>
                    <option value="ready_pickup">Ready for Pickup</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">Purchase Price</label>
                  <Input
                    type="number"
                    placeholder="0.00"
                    value={lotForm.purchasePrice}
                    onChange={e => setLotForm(f => ({ ...f, purchasePrice: e.target.value }))}
                    className="bg-white/5 border-white/10 text-white font-body h-9 text-sm"
                    data-testid="input-purchase-price"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">List Price</label>
                  <Input
                    type="number"
                    placeholder="0.00"
                    value={lotForm.listPrice}
                    onChange={e => setLotForm(f => ({ ...f, listPrice: e.target.value }))}
                    className="bg-white/5 border-white/10 text-white font-body h-9 text-sm"
                    data-testid="input-list-price"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">Stock #</label>
                  <Input
                    placeholder="STK-001"
                    value={lotForm.stockNumber}
                    onChange={e => setLotForm(f => ({ ...f, stockNumber: e.target.value }))}
                    className="bg-white/5 border-white/10 text-white font-body h-9 text-sm"
                    data-testid="input-stock-number"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">Mileage</label>
                  <Input
                    type="number"
                    placeholder="0"
                    value={lotForm.mileage}
                    onChange={e => setLotForm(f => ({ ...f, mileage: e.target.value }))}
                    className="bg-white/5 border-white/10 text-white font-body h-9 text-sm"
                    data-testid="input-mileage"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-zinc-400 font-body font-semibold block mb-1">Color</label>
                <Input
                  placeholder="White, Black, etc."
                  value={lotForm.color}
                  onChange={e => setLotForm(f => ({ ...f, color: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white font-body h-9 text-sm"
                  data-testid="input-color"
                />
              </div>
              <Button
                className="w-full bg-emerald-600 text-white hover:bg-emerald-500 font-body text-sm font-semibold h-9"
                onClick={handleAddToLot}
                disabled={addToLotMutation.isPending}
                data-testid="button-confirm-add-to-lot"
              >
                {addToLotMutation.isPending ? <><Loader2 size={14} className="mr-1.5 animate-spin" /> Adding...</> : "Add Vehicle to Lot"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!data && !decodeMutation.isPending && !decodeMutation.isError && (
        <div className="bg-[#161624] border border-white/5 rounded-lg p-12 text-center">
          <Car size={32} className="mx-auto text-zinc-700 mb-3" />
          <div className="text-sm text-zinc-500 font-body">Enter a VIN above to decode vehicle information</div>
          <div className="text-xs text-zinc-600 font-body mt-1">Uses NHTSA Vehicle Product Information Catalog</div>
        </div>
      )}
    </div>
  );
}
