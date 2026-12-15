import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { CreateFmsManagerDto, fmsApi, FmsManager } from "../api/fmsApi";
import { FmsFormBuilder } from "../components/FmsFormBuilder";
import { GenericFmsForm } from "./FmsFormsHubPage";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import "./Fms.css";

export function FmsFillPage() {
  const { fmsId } = useParams();
  const navigate = useNavigate();
  const [fms, setFms] = useState<FmsManager | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const user = useAuthStore((state: any) => state.user);
  const isSystemAdmin = user?.roles?.includes("System Admin");

  const loadForm = async () => {
    if (!fmsId) return;
    setLoading(true);
    try {
      const managers = await fmsApi.getAll();
      const active = managers.find((m) => m.id === fmsId);
      setFms(active || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForm();
  }, [fmsId]);

  if (loading) return <div style={{ padding: "2rem", textAlign: "center" }}>Loading form...</div>;
  if (!fms) return <div style={{ padding: "2rem", textAlign: "center" }}>Form not found.</div>;

  const handleSaveForm = async (data: CreateFmsManagerDto) => {
    await fmsApi.update(fms.id, data);
    await loadForm();
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="fms-container" style={{ padding: "20px" }}>
        <button
          onClick={() => setIsEditing(false)}
          style={{ marginBottom: "20px", padding: "8px 16px", background: "#6c757d", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}
        >
          ← Back to Form
        </button>
        <FmsFormBuilder initialData={fms} onSave={handleSaveForm} onCancel={() => setIsEditing(false)} />
      </div>
    );
  }

  const backPath = "/admin/fms/list-forms";

  return (
    <div className="fms-container" style={{ padding: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", gap: "10px", flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Fill Form: {fms.name}</h2>
        <div style={{ display: "flex", gap: "10px" }}>
          {isSystemAdmin && (
            <button
              onClick={() => setIsEditing(true)}
              style={{ padding: "8px 16px", background: "#ffc107", color: "#333", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" }}
            >
              ✏️ Edit Form Definition
            </button>
          )}
          <button
            onClick={() => navigate(backPath)}
            style={{ background: "#6c757d", color: "#fff", border: "none", padding: "8px 16px", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}
          >
            Back to List
          </button>
        </div>
      </div>

      <div style={{ background: "#fff", borderRadius: "8px", boxShadow: "0 2px 4px rgba(0,0,0,0.1)", overflow: "auto" }}>
        <GenericFmsForm fms={fms} />
      </div>
    </div>
  );
}
