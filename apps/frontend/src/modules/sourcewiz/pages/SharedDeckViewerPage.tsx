import React,{useEffect,useState} from 'react';
import {useParams} from 'react-router-dom';
import {catalogueShareApi,SharedDeckData} from '../api/catalogueShareApi';
import SourcewizBuyerCatalogueView from '../components/SourcewizBuyerCatalogueView';
export default function SharedDeckViewerPage(){
 const {token}=useParams<{token:string}>();
 const [deck,setDeck]=useState<SharedDeckData|null>(null),[password,setPassword]=useState(''),[passcode,setPasscode]=useState(''),[attempt,setAttempt]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(true),[requiresPassword,setRequiresPassword]=useState(false);
 useEffect(()=>{let active=true;setLoading(true);setDeck(null);
  if(!token){setError('Invalid catalogue link.');setLoading(false);return;}
  catalogueShareApi.getSharedDeckByToken(token,passcode).then(data=>{if(active){setDeck(data);setError('');setRequiresPassword(false);void catalogueShareApi.recordDeckView(token,passcode).catch(()=>{});}}).catch(err=>{if(active){setError(err.response?.data?.error?.message||'Catalogue unavailable.');setRequiresPassword(err.response?.status===401);}}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[token,passcode,attempt]);
 if(loading)return <p role="status">Loading catalogue…</p>;
 if(requiresPassword)return <form onSubmit={e=>{e.preventDefault();setPasscode(password);setAttempt(n=>n+1);}} style={{maxWidth:400,margin:'80px auto'}}><h2>Catalogue password</h2><p>{error}</p><input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/><button>View catalogue</button></form>;
 if(!deck)return <p role="alert">{error}</p>;
 return <SourcewizBuyerCatalogueView catalogueKey={deck.token} token={deck.token} passcode={passcode} catalogueName={deck.title} buyerCompany={deck.customerName||''} products={deck.products} selectedAttributes={(deck.fieldsConfig as any)?.selectedAttributes} includePricing={deck.includePricing!==false}/>;
}
