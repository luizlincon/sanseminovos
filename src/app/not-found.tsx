import Link from "next/link";
export default function NaoEncontrado() {
  return <div className="card py-12 text-center"><h2>Esse anúncio ou página não está mais disponível</h2><Link href="/" className="btn-1 mt-4">Ver anúncios</Link></div>;
}
