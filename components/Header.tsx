import { Show,  UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Button } from "./ui/button";
import { FilePlus2 } from "lucide-react";
import UpgradeButton from "./UpgradeButton";

function Header() {
  return (
    <div className="flex justify-between bg-white shadow-sm p-5 border-b">
      <Link href="/dashboard" className="text-2xl">
        Chat to <span className="text-sky-600">PDF</span>
      </Link>

      <Show when="signed-in">
        <div className="flex items-center space-x-2">
          <Button asChild variant="link" className="hidden md:flex">
            <Link href="/dashboard/upgrade">Pricing</Link>
          </Button>

          <Button asChild variant="outline" className="">
            <Link href="/dashboard">My Documents</Link>
          </Button>

          <Button asChild variant="outline" className="border-sky-600">
            <Link href="/dashboard/upload">
              <FilePlus2 className="text-sky-600" />
            </Link>
          </Button>

          {/* Upgrade Button */}
          <UpgradeButton />

          <UserButton />
        </div>
      </Show>
    </div>
  );
}

export default Header;
