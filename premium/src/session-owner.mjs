// A successful response may arrive after a logout or an account switch.
// Compare the account, not the access token, which can refresh mid-request.
export const accountChanged=()=>Object.assign(Error('Connexion requise. Vérifiez le compte actif.'),{status:401});
export async function assertSessionOwner(client,ownerId){
 if(!ownerId)throw accountChanged();
 let result;
 try{result=await client.auth.getSession();}catch{throw accountChanged();}
 if(result?.error||result?.data?.session?.user?.id!==ownerId)throw accountChanged();
}
